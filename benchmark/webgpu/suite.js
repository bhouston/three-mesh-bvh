import { Box3, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, TorusKnotGeometry, Vector3 } from 'three';
import { WebGPURenderer, StorageBufferAttribute } from 'three/webgpu';
import { storage, instanceIndex } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshBVH, SAH } from '/src/index.js';
import * as lib from '/src/webgpu/index.js';
import { getRaycastFirstHitFn } from '/src/webgpu/shapecastFns/getRaycastFirstHitFn.js';
import { getRaycastAnyHitFn } from '/src/webgpu/shapecastFns/getRaycastAnyHitFn.js';

// rays traced per dispatch and dispatches per completion fence. The batch is large enough that
// waiting on the fence is a negligible share of the time of the fastest queries.
const RAY_COUNT = 512 * 512;
const BATCH_SIZE = 16;
const WARMUP_BATCHES = 1;

function randomGenerator( seed = 12345 ) {

	return () => {

		seed = ( Math.imul( seed, 1664525 ) + 1013904223 ) >>> 0;
		return seed / 4294967296;

	};

}

const SCENES = {

	// one deep BLAS: a single 1M triangle mesh
	knot() {

		const geometry = new TorusKnotGeometry( 1, 0.35, 2048, 256 );
		return new Mesh( geometry );

	},

	// one deeper, irregular BLAS: 1M triangles of varied size, densest at the center
	debris() {

		const rand = randomGenerator( 7 );
		const count = 2 ** 20;
		const positions = new Float32Array( count * 9 );
		const center = new Vector3();
		for ( let i = 0; i < count; i ++ ) {

			center.set( rand() - 0.5, rand() - 0.5, rand() - 0.5 ).normalize().multiplyScalar( 10 * rand() ** 3 );

			const size = 0.002 * 50 ** rand();
			for ( let j = 0; j < 9; j ++ ) {

				positions[ i * 9 + j ] = center.getComponent( j % 3 ) + ( rand() - 0.5 ) * size;

			}

		}

		const geometry = new BufferGeometry();
		geometry.setAttribute( 'position', new BufferAttribute( positions, 3 ) );
		return new Mesh( geometry );

	},

	// TLAS and BLAS: 100 transformed meshes and 3 instances sharing a 32k triangle mesh
	instances() {

		const root = new Group();
		const geometry = new TorusKnotGeometry( 1, 0.35, 512, 32 );
		for ( let i = 0; i < 100; i ++ ) {

			const mesh = new Mesh( geometry );
			mesh.position.set( ( i % 5 - 2 ) * 2.5, ( Math.floor( i / 5 ) % 5 - 2 ) * 2.5, - Math.floor( i / 25 ) * 3 );
			mesh.scale.set( i % 2 ? - 0.7 : 1.2, 0.5 + i % 3, 1.3 );
			mesh.rotation.set( i * 0.17, i * 0.31, 0.2 );
			root.add( mesh );

		}

		const instances = new InstancedMesh( geometry, undefined, 3 );
		for ( let i = 0; i < 3; i ++ ) {

			instances.setMatrixAt( i, new Matrix4().makeTranslation( i * 2 - 2, 3, 2 ) );

		}

		root.add( instances );
		return root;

	},

};

// Camera rays form a perspective grid from the eye toward the scene center. Bounce and shadow
// rays leave camera hits in random directions in the normal hemisphere. Shadow rays have a
// finite length and use any-hit traversal. Closest-point inputs are near camera hits, on a
// regular grid across the scene bounds, or randomly distributed within those bounds.
const POINT_QUERIES = [ 'closest-near', 'closest-grid', 'closest-random' ];
const QUERIES = [ 'ray-camera', 'ray-bounce', 'ray-shadow', ...POINT_QUERIES ];

function makeRays( kind, box, eye, camera ) {

	const rand = randomGenerator();
	const rays = new Float32Array( RAY_COUNT * 8 );
	const center = box.getCenter( new Vector3() );
	const diagonal = box.getSize( new Vector3() ).length();
	const origin = new Vector3();
	const direction = new Vector3();
	const normal = new Vector3();
	const width = Math.sqrt( RAY_COUNT );
	const gridWidth = Math.round( Math.cbrt( RAY_COUNT ) );
	const size = box.getSize( new Vector3() );

	const forward = center.clone().sub( eye ).normalize();
	const right = new Vector3().crossVectors( forward, new Vector3( 0, 1, 0 ) ).normalize();
	const up = new Vector3().crossVectors( right, forward );

	const hits = [];
	for ( let i = 0; camera && i < RAY_COUNT; i ++ ) {

		if ( camera.results[ 8 * i + 3 ] >= 0 ) hits.push( i );

	}

	if ( camera && hits.length === 0 ) throw new Error( 'No camera ray hit the scene.' );

	for ( let i = 0; i < RAY_COUNT; i ++ ) {

		if ( kind === 'ray-camera' ) {

			const u = ( ( i % width ) + 0.5 ) / width - 0.5;
			const v = ( Math.floor( i / width ) + 0.5 ) / width - 0.5;
			origin.copy( eye );
			direction.copy( forward ).addScaledVector( right, u ).addScaledVector( up, v ).normalize();

		} else if ( kind === 'closest-grid' ) {

			const x = i % gridWidth;
			const y = Math.floor( i / gridWidth ) % gridWidth;
			const z = Math.floor( i / gridWidth ** 2 );
			origin.set( x + 0.5, y + 0.5, z + 0.5 ).divideScalar( gridWidth ).multiply( size ).add( box.min );

		} else if ( kind === 'closest-random' ) {

			origin.set( rand(), rand(), rand() ).multiply( size ).add( box.min );

		} else {

			// start just off of the surface, on the side the camera ray arrived from
			const offset = 8 * hits[ i % hits.length ];
			direction.fromArray( camera.rays, offset + 4 );
			origin.fromArray( camera.rays, offset ).addScaledVector( direction, camera.results[ offset + 3 ] );
			normal.fromArray( camera.results, offset ).normalize();
			if ( normal.dot( direction ) > 0 ) normal.negate();
			origin.addScaledVector( normal, ( kind === 'closest-near' ? 1e-2 : 1e-5 ) * diagonal );

			do {

				direction.set( rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1 );

			} while ( direction.lengthSq() > 1 );

			direction.normalize();
			if ( direction.dot( normal ) < 0 ) direction.negate();

		}

		const maxDist = kind === 'ray-shadow' ? diagonal * 0.25 : 0;
		rays.set( [ origin.x, origin.y, origin.z, maxDist, direction.x, direction.y, direction.z, 0 ], i * 8 );

	}

	return rays;

}

// Ray hits include normals for generating secondary rays. Point queries write the closest
// position and distance. Both use a distance of -1 for a miss. Shadows write an occlusion flag.
function makeKernel( data, rays, kind, fns = data.fns ) {

	const { wgslTagFn, wgslTagCode, rayStruct, rayIntersectionResultStruct, pointQueryResultStruct } = lib;
	const input = storage( new StorageBufferAttribute( rays, 4 ), 'vec4' ).toReadOnly();
	const isShadow = kind === 'ray-shadow';
	const isPointQuery = POINT_QUERIES.includes( kind );
	const resultStride = isShadow ? 1 : isPointQuery ? 4 : 8;
	const outputAttribute = isShadow ?
		new StorageBufferAttribute( new Uint32Array( RAY_COUNT ), 1 ) :
		new StorageBufferAttribute( RAY_COUNT * resultStride / 4, 4 );
	const output = storage( outputAttribute, isShadow ? 'uint' : 'vec4' );
	const shader = wgslTagFn/* wgsl */`
		fn runQuery( id: u32 ) -> void {

			${ isPointQuery ? wgslTagCode`
				var point: ${ pointQueryResultStruct };
				let found = ${ data.fns.closestPointToPoint }( ${ input }[ id * 2u ].xyz, &point );
				${ output }[ id ] = vec4f( point.closestPoint, select( - 1.0, sqrt( point.distanceSq ), found ) );
			` : wgslTagCode`
				var ray: ${ rayStruct };
				let a = ${ input }[ id * 2u ];
				ray.origin = a.xyz;
				ray.direction = ${ input }[ id * 2u + 1u ].xyz;
				ray.maxDist = a.w;

				${ isShadow ? wgslTagCode`
					${ output }[ id ] = select( 0u, 1u, ${ fns.raycastAnyHit }( ray ) );
				` : wgslTagCode`
					var hit: ${ rayIntersectionResultStruct };
					${ fns.raycastFirstHit }( ray, &hit );
					${ output }[ id * 2u ] = vec4f( hit.normal, select( - 1.0, hit.dist, hit.didHit ) );
					${ output }[ id * 2u + 1u ] = vec4f( hit.barycoord, hit.side );
				` }
			` }

		}
	`;

	return { kernel: shader( { id: instanceIndex } ).compute( RAY_COUNT, [ 64 ] ), outputAttribute, resultStride };

}

function buildMeshBVHs( root, targetLeafSize ) {

	if ( targetLeafSize === undefined ) return;

	// BVHComputeData reuses the BVHs attached to geometries.
	root.traverse( object => {

		if ( ! object.isMesh || object.isSkinnedMesh || object.isBatchedMesh ) return;

		const geometry = object.geometry;
		if ( ! geometry.boundsTree ) geometry.boundsTree = new MeshBVH( geometry, { strategy: SAH, targetLeafSize } );

	} );

}

window.run = async ( { duration = 5, rounds = 2, model, scenes, targetLeafSize, inlineTriangles = true, variants = [ 'base' ], queries = QUERIES } = {} ) => {

	// a glTF file is a scene of its own, as the generated scenes lack the large and thin triangles
	// of real models
	if ( model ) SCENES.model = async () => ( await new GLTFLoader().loadAsync( model ) ).scene;
	scenes = scenes || Object.keys( SCENES );

	const adapter = await navigator.gpu?.requestAdapter();
	if ( ! adapter ) throw new Error( 'WebGPU is not available.' );

	const { vendor, architecture, device: deviceName, description } = adapter.info;
	const adapterInfo = { vendor, architecture, device: deviceName, description };
	console.log( 'Adapter: ' + JSON.stringify( adapterInfo ) );

	// use the logged adapter's device so the results are of that adapter
	const device = await adapter.requestDevice();
	const createShaderModule = device.createShaderModule.bind( device );
	const seen = new Set();
	device.createShaderModule = descriptor => {

		const code = descriptor.code;
		const key = [ /bvh_closestHit/.test( code ), /=\s*bvh_rayTriangleDistance\s*\(/.test( code ), /localDirection/.test( code ), /AnyHit/.test( code ) ].join();
		if ( /bvh_Raycast/.test( code ) && ! seen.has( key ) ) {

			seen.add( key );
			console.log( `shader [${ globalThis.BVH_VARIANT }]: closestHit var, triangle fn call, post-loop retest, any hit = ${ key }` );

		}

		return createShaderModule( descriptor );

	};
	const renderer = new WebGPURenderer( { device } );
	await renderer.init();

	const queue = device.queue;
	const failures = [];
	const trials = [];
	const summary = [];
	const sceneSummary = [];
	device.addEventListener( 'uncapturederror', event => failures.push( { gpuError: event.error.message } ) );

	for ( const scene of scenes ) {

		const root = await SCENES[ scene ]();
		root.updateMatrixWorld( true );

		// The camera looks toward the scene center from beyond its bounds.
		const box = new Box3().setFromObject( root );
		const sceneEye = box.getCenter( new Vector3() );
		sceneEye.z += box.getSize( new Vector3() ).length();

		let camera = null;

		// ponytail: one build, which also warms up the core library, so this only shows large
		// differences. Repeat the build if small ones matter.
		const start = performance.now();
		const data = new lib.BVHComputeData( root, { inlineTriangles } );
		buildMeshBVHs( root, targetLeafSize );
		await data.update();
		const buildMs = performance.now() - start;

		for ( const query of queries ) {

			// compile each variant, read back the results and compare them with those of the first
			const rays = makeRays( query, box, sceneEye, camera );
			const isShadow = query === 'ray-shadow';
			const kernels = [];
			let first = null;
			for ( const variant of variants ) {

				globalThis.BVH_VARIANT = variant;
				const fns = POINT_QUERIES.includes( query ) ? data.fns : { raycastFirstHit: getRaycastFirstHitFn( data ), raycastAnyHit: getRaycastAnyHitFn( data ) };
				const { kernel, outputAttribute, resultStride } = makeKernel( data, rays, query, fns );
				await renderer.computeAsync( kernel );
				const buffer = await renderer.getArrayBufferAsync( outputAttribute );
				const results = isShadow ? new Uint32Array( buffer.slice( 0 ) ) : new Float32Array( buffer.slice( 0 ) );
				kernels.push( kernel );
				if ( query === 'ray-camera' && ! camera ) camera = { rays, results };

				const hitOffset = isShadow ? 0 : 3;
				const hitThreshold = isShadow ? 1 : 0;
				let hits = 0;
				for ( let i = 0; i < RAY_COUNT; i ++ ) {

					if ( results[ resultStride * i + hitOffset ] >= hitThreshold ) hits ++;

				}

				// bitwise differences and the largest absolute difference from the first variant
				let differing = 0, maxDiff = 0; const hist = {};
				if ( first ) {

					const a = new Uint32Array( first.buffer ), b = new Uint32Array( results.buffer );
					for ( let i = 0; i < a.length; i ++ ) {

						if ( a[ i ] !== b[ i ] ) {

							differing ++;
							const d = Math.abs( first[ i ] - results[ i ] );
							maxDiff = Math.max( maxDiff, d );
							const k = `slot${ i % 8 } 1e${ Math.ceil( Math.log10( d ) ) }`;
							hist[ k ] = ( hist[ k ] || 0 ) + 1;

						}

					}

				} else first = results;

				console.log( `${ scene } ${ query } ${ variant }: ${ hits } / ${ RAY_COUNT } queries hit, ${ differing } / ${ results.length } values differ from ${ variants[ 0 ] }, max abs diff ${ maxDiff } ${ JSON.stringify( hist ) }` );

			}

			// Run for a fixed time per round and count the dispatches the GPU has completed, one
			// variant after another within each round.
			const mqueries = variants.map( () => [] );
			for ( let round = 0; round < rounds; round ++ ) {

				for ( let vi = 0; vi < variants.length; vi ++ ) {

					const kernel = kernels[ vi ];
					for ( let i = 0; i < WARMUP_BATCHES * BATCH_SIZE; i ++ ) renderer.compute( kernel );
					await queue.onSubmittedWorkDone();

					const start = performance.now();
					let end = start;
					let completed = 0;
					do {

						for ( let i = 0; i < BATCH_SIZE; i ++ ) renderer.compute( kernel );
						await queue.onSubmittedWorkDone();
						completed += BATCH_SIZE;
						end = performance.now();

					} while ( end - start < duration * 1000 );

					const trial = { scene, query, variant: variants[ vi ], round, completed, seconds: ( end - start ) / 1000 };
					trial.mqueries = completed * RAY_COUNT / trial.seconds / 1e6;
					mqueries[ vi ].push( trial.mqueries );
					trials.push( trial );
					console.log( JSON.stringify( trial ) );

				}

			}

			// the spread is half of the range between rounds relative to the mean, as an estimate of the noise
			variants.forEach( ( variant, vi ) => {

				const mean = mqueries[ vi ].reduce( ( a, b ) => a + b ) / mqueries[ vi ].length;
				summary.push( {
					scene,
					query: query + ' ' + variant,
					mqueries: mean,
					spread: ( Math.max( ...mqueries[ vi ] ) - Math.min( ...mqueries[ vi ] ) ) / 2 / mean,
				} );

			} );

		}

		sceneSummary.push( {
			scene,
			buildMs,
			nodeBytes: data.storage.nodes.proxyNode.value.array.byteLength,
			geometryBytes: data.storage.geometry.proxyNode.value.array.byteLength,
		} );

		data.dispose();

	}

	renderer.dispose();
	device.destroy();
	return { adapter: adapterInfo, rayCount: RAY_COUNT, batchSize: BATCH_SIZE, summary, scenes: sceneSummary, trials, failures };

};
