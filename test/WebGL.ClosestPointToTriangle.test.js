import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import { generateClosestPointToTriangleCases, getClosestPointToTriangleErrors } from './utils.js';

// Opt in with BVH_WEBGL_TESTS=1 npm test -- test/WebGL.ClosestPointToTriangle.test.js.
// These tests require a real hardware renderer, with no software fallback.
describe.skipIf( ! process.env.BVH_WEBGL_TESTS )( 'WebGL closestPointToTriangle', () => {

	let browser, page, server;
	const errors = [];

	beforeAll( async () => {

		server = await createServer( { configFile: false, root: process.cwd(), server: { port: 0 } } );
		await server.listen();
		browser = await puppeteer.launch( { headless: true } );
		page = await browser.newPage();
		page.on( 'pageerror', error => errors.push( error.message ) );
		page.on( 'console', message => {

			if ( message.type() === 'error' ) errors.push( message.text() );

		} );
		await page.goto( `http://localhost:${ server.httpServer.address().port }/test/webgl/closestPointToTriangle.html` );
		await page.waitForFunction( () => window.ready || window.initError, { timeout: 20000 } );
		const initError = await page.evaluate( () => window.initError );
		if ( initError ) throw new Error( initError );
		console.log( 'WebGL renderer:', await page.evaluate( () => window.rendererInfo ) );

	}, 30000 );

	afterAll( async () => {

		await browser?.close();
		await server?.close();

	} );

	it( 'matches the CPU result for acute and obtuse triangles', async () => {

		const cases = generateClosestPointToTriangleCases();
		const values = await page.evaluate( c => window.testClosestPointToTriangle( c ), cases );
		const barycoords = values.filter( ( v, i ) => i % 6 < 3 );
		const points = values.filter( ( v, i ) => i % 6 >= 3 );
		const maxErrors = getClosestPointToTriangleErrors( cases, barycoords, points );
		// f32 rounding reaches 1e-5 on the thinnest triangles, which have a 4 degree corner
		expect( maxErrors.point ).toBeLessThan( 1e-4 );
		expect( maxErrors.barycoord ).toBeLessThan( 1e-4 );
		expect( errors ).toEqual( [] );

	} );

} );
