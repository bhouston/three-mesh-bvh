// Measures the WebGPU ray and closest point query throughput of the working tree.
//
//   npm run benchmark-webgpu -- --help
//
// To compare two branches, run it on each, for example by merging this branch into the other.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import puppeteer from 'puppeteer';
import yargs from 'yargs';
import { hideBin } from 'yargs/helpers';

const GIT = process.env.GIT || 'git';

function positiveNumber( name, isValid = Number.isFinite ) {

	return value => {

		if ( ! isValid( value ) || value <= 0 ) {

			throw new Error( `Invalid --${ name } value: ${ value }` );

		}

		return value;

	};

}

const args = yargs( hideBin( process.argv ) )
	.scriptName( 'npm run benchmark-webgpu --' )
	.usage( '$0 [options]' )
	.parserConfiguration( { 'duplicate-arguments-array': false } )
	.options( {
		duration: {
			type: 'number',
			requiresArg: true,
			default: 5,
			coerce: positiveNumber( 'duration' ),
			describe: 'Measurement duration in seconds per round',
		},
		rounds: {
			type: 'number',
			requiresArg: true,
			default: 2,
			coerce: positiveNumber( 'rounds', Number.isSafeInteger ),
			describe: 'Number of measurement rounds',
		},
		scenes: {
			type: 'string',
			requiresArg: true,
			coerce: value => value.split( ',' ),
			describe: 'Comma-separated scene names (default: all)',
		},
		out: {
			type: 'string',
			requiresArg: true,
			describe: 'Write JSON results to this file',
		},
		model: {
			type: 'string',
			requiresArg: true,
			describe: 'Add a glTF file as the "model" scene',
		},
		inlineTriangles: {
			type: 'boolean',
			default: true,
			describe: 'Store triangles inline, where BVHComputeData supports it',
		},
		variants: { type: 'string', requiresArg: true, default: 'base', coerce: value => value.split( ',' ) },
		queries: { type: 'string', requiresArg: true, coerce: value => value.split( ',' ) },
		targetLeafSize: {
			type: 'number',
			requiresArg: true,
			coerce: positiveNumber( 'targetLeafSize', Number.isSafeInteger ),
			describe: 'Target leaf size for SAH mesh BVH builds',
		},
	} )
	.strict()
	.help()
	.version( false )
	.parseSync();

async function main() {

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
			duration: args.duration,
			rounds: args.rounds,
			scenes: args.scenes,
			model: args.model && '/@fs/' + resolve( args.model ),
			targetLeafSize: args.targetLeafSize,
			inlineTriangles: args.inlineTriangles,
			variants: args.variants,
			queries: args.queries,
		} );
		result.head = execFileSync( GIT, [ 'rev-parse', 'HEAD' ], { encoding: 'utf8' } ).trim();
		result.browser = await browser.version();
		result.options = { targetLeafSize: args.targetLeafSize, inlineTriangles: args.inlineTriangles };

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
