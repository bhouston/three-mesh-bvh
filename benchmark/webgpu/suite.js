import { Box3, BufferAttribute, BufferGeometry, Group, InstancedMesh, Matrix4, Mesh, TorusKnotGeometry, Vector3 } from 'three';
import { WebGPURenderer, StorageBufferAttribute } from 'three/webgpu';
import { storage, instanceIndex } from 'three/tsl';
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

// "camera" rays are a coherent perspective grid from outside of the scene. "diffuse" rays are
// incoherent, starting inside of the scene bounds in random directions. "shadow" rays are diffuse
// rays with a finite length, traced as an any-hit query.
const RAYS = [ 'camera', 'diffuse', 'shadow' ];
function makeRays( kind, box ) {

	const rand = randomGenerator();
	const rays = new Float32Array( RAY_COUNT * 8 );
	const center = box.getCenter( new Vector3() );
	const size = box.getSize( new Vector3() );
	const origin = new Vector3();
	const direction = new Vector3();
	const width = Math.sqrt( RAY_COUNT );
	for ( let i = 0; i < RAY_COUNT; i ++ ) {

		if ( kind === 'camera' ) {

			const u = ( ( i % width ) + 0.5 ) / width - 0.5;
			const v = ( Math.floor( i / width ) + 0.5 ) / width - 0.5;
			origin.copy( center ).z += size.length();
			direction.set( u, v, - 1 ).normalize();

		} else {

			origin.set( rand() - 0.5, rand() - 0.5, rand() - 0.5 ).multiply( size ).add( center );
			direction.set( rand() - 0.5, rand() - 0.5, rand() - 0.5 ).normalize();

		}

		const maxDist = kind === 'shadow' ? size.length() * 0.25 : 0;
		rays.set( [ origin.x, origin.y, origin.z, maxDist, direction.x, direction.y, direction.z, 0 ], i * 8 );

	}

	return rays;

}

// one dispatch traces every ray and writes whether it hit, at what distance and a sum of the rest
// of the hit, so all of it is computed and compared
function makeKernel( lib, data, rays, anyHit ) {

	const { wgslTagFn, wgslTagCode, rayStruct, rayIntersectionResultStruct } = lib;
	const input = storage( new StorageBufferAttribute( rays, 4 ), 'vec4' ).toReadOnly();
	const outputAttribute = new StorageBufferAttribute( RAY_COUNT * 3, 1 );
	const output = storage( outputAttribute, 'float' );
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
			${ output }[ id * 3u ] = f32( hit.didHit );
			${ output }[ id * 3u + 1u ] = hit.dist;
			${ output }[ id * 3u + 2u ] = dot( hit.normal, vec3f( 1.0, 2.0, 4.0 ) ) + 8.0 * hit.side + dot( hit.barycoord, vec3f( 16.0, 32.0, 64.0 ) );

		}
	`;

	return { kernel: shader( { id: instanceIndex } ).compute( RAY_COUNT, [ 64 ] ), outputAttribute };

}

// the size of the index, vertex attribute and inlined triangle data
function geometryBytes( data ) {

	const { geometry, triangles } = data.storage;
	return geometry.proxyNode.value.array.byteLength + ( data.inlineTriangles ? triangles.proxyNode.value.array.byteLength : 0 );

}

window.run = async ( { seconds = 5, rounds = 2, scenes = Object.keys( SCENES ), options = {} } = {} ) => {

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

		const root = SCENES[ scene ]();
		root.updateMatrixWorld( true );

		const box = new Box3().setFromObject( root );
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
			const rays = makeRays( rayKind, box );
			const kernels = {};
			const results = {};
			for ( const name of names ) {

				kernels[ name ] = makeKernel( IMPLEMENTATIONS[ name ], datas[ name ], rays, rayKind === 'shadow' );
				await renderer.computeAsync( kernels[ name ].kernel );
				results[ name ] = new Float32Array( await renderer.getArrayBufferAsync( kernels[ name ].outputAttribute ) );

			}

			let mismatches = 0;
			let hits = 0;
			for ( let i = 0; i < RAY_COUNT; i ++ ) {

				const didHit = results.ref[ 3 * i ];
				const dist = results.ref[ 3 * i + 1 ];
				hits += didHit;
				if (
					didHit !== results.head[ 3 * i ] ||
					Math.abs( dist - results.head[ 3 * i + 1 ] ) > 1e-4 * Math.max( 1, dist ) ||
					Math.abs( results.ref[ 3 * i + 2 ] - results.head[ 3 * i + 2 ] ) > 1e-2
				) {

					mismatches ++;

				}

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
