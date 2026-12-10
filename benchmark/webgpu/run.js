// Measures the WebGPU ray and closest point query throughput of the working tree.
//
//   npm run benchmark-webgpu -- [--seconds=5] [--rounds=2] [--scenes=knot,debris,instances] [--out=results.json] [--model=scene.glb] [--eye=x,y,z]
//     [--inlineTriangles] [--spatialSplits] [--primitiveIntersectCost=1] [--targetLeafSize=1]
//
// To compare two branches, run it on each, for example by merging this branch into the other.
// "--primitiveIntersectCost" and "--targetLeafSize" tune SAH mesh BVH builds. "--model" adds a
// glTF file as the "model" scene and "--eye" places the camera, which looks at the scene center.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';

const args = Object.fromEntries( process.argv.slice( 2 ).map( arg => arg.replace( /^--/, '' ).split( '=' ) ) );
const GIT = process.env.GIT || 'git';

function readPositiveNumber( name, valid = Number.isFinite ) {

	if ( ! ( name in args ) ) return undefined;

	const value = Number( args[ name ] );
	if ( value <= 0 || ! valid( value ) ) {

		throw new Error( `Invalid --${ name } value: ${ args[ name ] }` );

	}

	return value;

}

async function main() {

	const options = {
		inlineTriangles: 'inlineTriangles' in args,
		spatialSplits: 'spatialSplits' in args,
		primitiveIntersectCost: readPositiveNumber( 'primitiveIntersectCost' ),
		targetLeafSize: readPositiveNumber( 'targetLeafSize', Number.isSafeInteger ),
	};

	const server = await createServer( {
		configFile: false,
		root: process.cwd(),
		server: { port: 0, hmr: false, watch: null, fs: { strict: false } },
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
			options,
		} );
		result.head = execFileSync( GIT, [ 'rev-parse', 'HEAD' ], { encoding: 'utf8' } ).trim();
		result.browser = await browser.version();
		result.options = options;

		console.log( '\n| Scene | Query | Mqueries/s | Spread |' );
		console.log( '| --- | --- | ---: | ---: |' );
		result.summary.forEach( r => {

			console.log( `| ${ r.scene } | ${ r.query } | ${ r.mqueries.toFixed( 2 ) } | ±${ ( 100 * r.spread ).toFixed( 1 ) }% |` );

		} );

		console.log( '\n| Scene | Build ms | MB |' );
		console.log( '| --- | ---: | ---: |' );
		result.scenes.forEach( r => {

			console.log( `| ${ r.scene } | ${ r.buildMs.toFixed( 0 ) } | ${ ( ( r.nodeBytes + r.geometryBytes ) / 2 ** 20 ).toFixed( 2 ) } |` );

		} );

		if ( args.out ) {

			writeFileSync( args.out, JSON.stringify( result, null, '\t' ) + '\n' );

		}

		if ( result.failures.length ) {

			console.error( '\nGPU errors: ' + JSON.stringify( result.failures ) );
			process.exitCode = 1;

		}

	} finally {

		await browser?.close();
		await server.close();

	}

}

main();
