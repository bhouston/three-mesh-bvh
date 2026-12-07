import { Box3, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, TorusKnotGeometry, Vector3 } from 'three';
import { WebGPURenderer, StorageBufferAttribute } from 'three/webgpu';
import { storage, instanceIndex } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as head from '/src/webgpu/index.js';
import * as ref from '/@ref/src/webgpu/index.js';

const IMPLEMENTATIONS = { ref, head };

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

// "camera" rays are a coherent perspective grid from the eye toward the center of the scene.
// "diffuse" rays are incoherent, leaving the surfaces the camera rays hit in random directions
// of the hemisphere of the normal. "shadow" rays are diffuse rays with a finite length, traced
// as an any-hit query. "camera" is the rays and hits of the camera rays, for the other kinds.
const RAYS = [ 'camera', 'diffuse', 'shadow' ];
function makeRays( kind, box, eye, camera ) {

	const rand = randomGenerator();
	const rays = new Float32Array( RAY_COUNT * 8 );
	const center = box.getCenter( new Vector3() );
	const diagonal = box.getSize( new Vector3() ).length();
	const origin = new Vector3();
	const direction = new Vector3();
	const normal = new Vector3();
	const width = Math.sqrt( RAY_COUNT );

	const forward = center.clone().sub( eye ).normalize();
	const right = new Vector3().crossVectors( forward, new Vector3( 0, 1, 0 ) ).normalize();
	const up = new Vector3().crossVectors( right, forward );

	const hits = [];
	for ( let i = 0; camera && i < RAY_COUNT; i ++ ) {

		if ( camera.results[ 8 * i + 3 ] >= 0 ) hits.push( i );

	}

	if ( camera && hits.length === 0 ) throw new Error( 'No camera ray hit the scene.' );

	for ( let i = 0; i < RAY_COUNT; i ++ ) {

		if ( kind === 'camera' ) {

			const u = ( ( i % width ) + 0.5 ) / width - 0.5;
			const v = ( Math.floor( i / width ) + 0.5 ) / width - 0.5;
			origin.copy( eye );
			direction.copy( forward ).addScaledVector( right, u ).addScaledVector( up, v ).normalize();

		} else {

			// start just off of the surface, on the side the camera ray arrived from
			const offset = 8 * hits[ i % hits.length ];
			direction.fromArray( camera.rays, offset + 4 );
			origin.fromArray( camera.rays, offset ).addScaledVector( direction, camera.results[ offset + 3 ] );
			normal.fromArray( camera.results, offset ).normalize();
			if ( normal.dot( direction ) > 0 ) normal.negate();
			origin.addScaledVector( normal, 1e-5 * diagonal );

			do {

				direction.set( rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1 );

			} while ( direction.lengthSq() > 1 );

			direction.normalize();
			if ( direction.dot( normal ) < 0 ) direction.negate();

		}

		const maxDist = kind === 'shadow' ? diagonal * 0.25 : 0;
		rays.set( [ origin.x, origin.y, origin.z, maxDist, direction.x, direction.y, direction.z, 0 ], i * 8 );

	}

	return rays;

}

// one dispatch traces every ray and writes the normal, distance, barycoord and side of its hit,
// with a distance of -1 for a miss, so all of it is computed and compared
function makeKernel( lib, data, rays, anyHit ) {

	const { wgslTagFn, wgslTagCode, rayStruct, rayIntersectionResultStruct } = lib;
	const input = storage( new StorageBufferAttribute( rays, 4 ), 'vec4' ).toReadOnly();
	const outputAttribute = new StorageBufferAttribute( RAY_COUNT * 2, 4 );
	const output = storage( outputAttribute, 'vec4' );
	const shader = wgslTagFn/* wgsl */`
		fn runRay( id: u32 ) -> void {

			var ray: ${ rayStruct };
			let a = ${ input }[ id * 2u ];
			let b = ${ input }[ id * 2u + 1u ];
			ray.origin = a.xyz;
			ray.direction = b.xyz;
			ray.maxDist = a.w;

			var hit: ${ rayIntersectionResultStruct };
			${ anyHit ? wgslTagCode`hit.didHit = ${ data.fns.raycastAnyHit }( ray );` : wgslTagCode`${ data.fns.raycastFirstHit }( ray, &hit );` }
			${ output }[ id * 2u ] = vec4f( hit.normal, select( - 1.0, hit.dist, hit.didHit ) );
			${ output }[ id * 2u + 1u ] = vec4f( hit.barycoord, hit.side );

		}
	`;

	return { kernel: shader( { id: instanceIndex } ).compute( RAY_COUNT, [ 64 ] ), outputAttribute };

}

// the size of the index, vertex attribute and inlined triangle data
function geometryBytes( data ) {

	const { geometry, triangles } = data.storage;
	return geometry.proxyNode.value.array.byteLength + ( data.inlineTriangles ? triangles.proxyNode.value.array.byteLength : 0 );

}

window.run = async ( { seconds = 5, rounds = 2, model, scenes, eye, options = {} } = {} ) => {

	// a glTF file is a scene of its own, as the generated scenes lack the large and thin triangles
	// of real models
	if ( model ) SCENES.model = async () => ( await new GLTFLoader().loadAsync( model ) ).scene;
	scenes = scenes || Object.keys( SCENES );

	const adapter = await navigator.gpu?.requestAdapter();
	if ( ! adapter ) throw new Error( 'A hardware WebGPU adapter is required.' );

	const { vendor, architecture, device: deviceName, description } = adapter.info;
	const adapterInfo = { vendor, architecture, device: deviceName, description };
	if ( adapter.info.isFallbackAdapter || /swiftshader|llvmpipe|lavapipe|software/i.test( JSON.stringify( adapterInfo ) ) ) {

		throw new Error( 'Software WebGPU adapters are not supported.' );

	}

	console.log( 'Adapter: ' + JSON.stringify( adapterInfo ) );

	// use the verified adapter's device so the renderer cannot select a fallback adapter
	const device = await adapter.requestDevice();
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

		// by default the camera looks at the scene from outside of it
		const box = new Box3().setFromObject( root );
		const sceneEye = eye ? new Vector3( ...eye ) : box.getCenter( new Vector3() );
		if ( ! eye ) sceneEye.z += box.getSize( new Vector3() ).length();

		let camera = null;
		const names = Object.keys( IMPLEMENTATIONS );
		const datas = {};
		const buildMs = {};
		for ( const name of names ) {

			// ponytail: one build each and the first also warms up the shared core library, so
			// this only shows large differences. Repeat the builds if small ones matter.
			const start = performance.now();
			datas[ name ] = new IMPLEMENTATIONS[ name ].BVHComputeData( root, options );
			await datas[ name ].update();
			buildMs[ name ] = performance.now() - start;

		}

		for ( const rayKind of RAYS ) {

			// compile, then check that both implementations return the same results
			const rays = makeRays( rayKind, box, sceneEye, camera );
			const kernels = {};
			const results = {};
			for ( const name of names ) {

				kernels[ name ] = makeKernel( IMPLEMENTATIONS[ name ], datas[ name ], rays, rayKind === 'shadow' );
				await renderer.computeAsync( kernels[ name ].kernel );
				results[ name ] = new Float32Array( await renderer.getArrayBufferAsync( kernels[ name ].outputAttribute ) );

			}

			if ( rayKind === 'camera' ) camera = { rays, results: results.ref };

			let mismatches = 0;
			let hits = 0;
			for ( let i = 0; i < RAY_COUNT; i ++ ) {

				const dist = results.ref[ 8 * i + 3 ];
				let same = Math.abs( dist - results.head[ 8 * i + 3 ] ) <= 1e-4 * Math.max( 1, dist );
				for ( let j = 0; j < 8; j ++ ) {

					same = same && ( j === 3 || Math.abs( results.ref[ 8 * i + j ] - results.head[ 8 * i + j ] ) <= 1e-3 );

				}

				if ( dist >= 0 ) hits ++;
				if ( ! same ) mismatches ++;

			}

			console.log( `${ scene } ${ rayKind }: ${ hits } / ${ RAY_COUNT } rays hit, ${ mismatches } mismatches` );
			if ( mismatches ) {

				failures.push( { scene, rays: rayKind, mismatches } );

			}

			// Run each implementation in turn for a fixed time and count the dispatches the GPU has
			// completed. The order alternates per round to cancel out thermal drift.
			const mrays = Object.fromEntries( names.map( name => [ name, []] ) );
			for ( let round = 0; round < rounds; round ++ ) {

				for ( const name of round % 2 ? names.slice().reverse() : names ) {

					const { kernel } = kernels[ name ];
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

					} while ( end - start < seconds * 1000 );

					const trial = { scene, rays: rayKind, implementation: name, round, completed, seconds: ( end - start ) / 1000 };
					trial.mrays = completed * RAY_COUNT / trial.seconds / 1e6;
					mrays[ name ].push( trial.mrays );
					trials.push( trial );
					console.log( JSON.stringify( trial ) );

				}

			}

			// the spread is half of the range of the change between rounds, as an estimate of the noise
			const mean = values => values.reduce( ( a, b ) => a + b ) / values.length;
			const ratios = mrays.head.map( ( value, round ) => value / mrays.ref[ round ] );
			summary.push( {
				scene,
				rays: rayKind,
				ref: mean( mrays.ref ),
				head: mean( mrays.head ),
				spread: ( Math.max( ...ratios ) - Math.min( ...ratios ) ) / 2,
			} );

		}

		sceneSummary.push( {
			scene,
			refBuildMs: buildMs.ref,
			headBuildMs: buildMs.head,
			refNodeBytes: datas.ref.storage.nodes.proxyNode.value.array.byteLength,
			headNodeBytes: datas.head.storage.nodes.proxyNode.value.array.byteLength,
			refGeometryBytes: geometryBytes( datas.ref ),
			headGeometryBytes: geometryBytes( datas.head ),
		} );

		names.forEach( name => datas[ name ].dispose() );

	}

	renderer.dispose();
	device.destroy();
	return { adapter: adapterInfo, rayCount: RAY_COUNT, batchSize: BATCH_SIZE, summary, scenes: sceneSummary, trials, failures };

};
