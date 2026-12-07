// Measures the WebGPU ray query throughput of the working tree against a git ref.
//
//   node benchmark/webgpu/run.js [--ref=master] [--seconds=5] [--rounds=2] [--out=results.json] [--model=scene.glb] [--eye=x,y,z] [--inlineTriangles] [--spatialSplits]
//
// "src/webgpu" of the ref is served beside the working tree, so both implementations trace the
// same rays against the same scenes in one page. "--inlineTriangles" and "--spatialSplits" set those
// options of BVHComputeData, which a ref without them ignores. "--model" adds a glTF file as the
// "model" scene and "--eye" places the camera, which looks at the center of the scene. Requires a
// hardware WebGPU adapter.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';

const args = Object.fromEntries( process.argv.slice( 2 ).map( arg => arg.replace( /^--/, '' ).split( '=' ) ) );
const ref = args.ref || 'master';
const GIT = process.env.GIT || 'git';
const REF_DIR = 'src/webgpu/';
const REF_PREFIX = '\0ref/';

// serves "/@ref/src/webgpu/*" from the git ref. Imports that leave that directory resolve to the
// working tree, so both implementations share one copy of the core library and its classes.
const refPlugin = {
	name: 'git-ref',
	enforce: 'pre',
	resolveId( id, importer ) {

		if ( id.startsWith( '/@ref/' ) ) {

			return REF_PREFIX + id.slice( '/@ref/'.length );

		}

		if ( importer?.startsWith( REF_PREFIX ) && id.startsWith( '.' ) ) {

			const path = posix.join( posix.dirname( importer.slice( REF_PREFIX.length ) ), id );
			return path.startsWith( REF_DIR ) ? REF_PREFIX + path : resolve( path );

		}

	},
	load( id ) {

		if ( id.startsWith( REF_PREFIX ) ) {

			return execFileSync( GIT, [ 'show', `${ ref }:${ id.slice( REF_PREFIX.length ) }` ], { encoding: 'utf8' } );

		}

	},
};

async function main() {

	const server = await createServer( {
		configFile: false,
		root: process.cwd(),
		server: { port: 0, hmr: false, watch: null, fs: { strict: false } },
		plugins: [ refPlugin ],
	} );

	let browser;
	try {

		await server.listen();
		browser = await puppeteer.launch( {
			headless: true,
			protocolTimeout: 0,
			args: [ '--enable-unsafe-webgpu', '--disable-frame-rate-limit', '--disable-gpu-vsync' ],
		} );

		const page = await browser.newPage();
		page.on( 'console', msg => console.log( msg.text() ) );
		page.on( 'pageerror', error => console.error( error ) );
		await page.goto( `http://localhost:${ server.httpServer.address().port }/benchmark/webgpu/` );
		await page.waitForFunction( 'window.run !== undefined' );

		const result = await page.evaluate( options => window.run( options ), {
			seconds: Number( args.seconds || 5 ),
			rounds: Number( args.rounds || 2 ),
			scenes: args.scenes?.split( ',' ),
			model: args.model && '/@fs/' + resolve( args.model ),
			eye: args.eye?.split( ',' ).map( Number ),
			options: { inlineTriangles: 'inlineTriangles' in args, spatialSplits: 'spatialSplits' in args },
		} );
		result.ref = execFileSync( GIT, [ 'rev-parse', ref ], { encoding: 'utf8' } ).trim();
		result.head = execFileSync( GIT, [ 'rev-parse', 'HEAD' ], { encoding: 'utf8' } ).trim();
		result.browser = await browser.version();

		console.log( `\n| Scene | Rays | ${ ref } Mrays/s | HEAD Mrays/s | Change | Spread |` );
		console.log( '| --- | --- | ---: | ---: | ---: | ---: |' );
		result.summary.forEach( r => {

			const change = ( 100 * ( r.head / r.ref - 1 ) ).toFixed( 1 );
			console.log( `| ${ r.scene } | ${ r.rays } | ${ r.ref.toFixed( 2 ) } | ${ r.head.toFixed( 2 ) } | ${ change > 0 ? '+' : '' }${ change }% | ±${ ( 100 * r.spread ).toFixed( 1 ) }% |` );

		} );

		console.log( `\n| Scene | ${ ref } build ms | HEAD build ms | ${ ref } MB | HEAD MB |` );
		const megabytes = ( nodes, geometry ) => ( ( nodes + geometry ) / 2 ** 20 ).toFixed( 2 );
		console.log( '| --- | ---: | ---: | ---: | ---: |' );
		result.scenes.forEach( r => {

			console.log( `| ${ r.scene } | ${ r.refBuildMs.toFixed( 0 ) } | ${ r.headBuildMs.toFixed( 0 ) } | ${ megabytes( r.refNodeBytes, r.refGeometryBytes ) } | ${ megabytes( r.headNodeBytes, r.headGeometryBytes ) } |` );

		} );

		if ( args.out ) {

			writeFileSync( args.out, JSON.stringify( result, null, '\t' ) + '\n' );

		}

		if ( result.failures.length ) {

			console.error( `\n${ result.failures.length } result mismatches between ${ ref } and HEAD.` );
			process.exitCode = 1;

		}

	} finally {

		await browser?.close();
		await server.close();

	}

}

main();
