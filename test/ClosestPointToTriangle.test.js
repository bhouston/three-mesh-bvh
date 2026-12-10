import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import { Triangle, Vector3 } from 'three';

// 12 floats per case: the point, then the three triangle vertices. Every triangle is queried at its
// vertices, edge midpoints and centroid, and at random points around it, in and out of its plane.
function generateCases() {

	// mulberry32
	let seed = 1;
	const random = () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

	const randomVector = scale => new Vector3( random() - 0.5, random() - 0.5, random() - 0.5 ).multiplyScalar( 2 * scale );
	const cases = [];
	for ( let i = 0; i < 32; i ++ ) {

		const a = randomVector( 1 );
		const b = randomVector( 1 );
		const c = randomVector( 1 );
		if ( i % 2 === 1 ) {

			// obtuse at "b": "c" continues past "b" along the "ab" edge, bent by 10 to 60 degrees
			const ab = b.clone().sub( a );
			const perpendicular = randomVector( 1 ).cross( ab ).normalize();
			const angle = ( 10 + 50 * random() ) * Math.PI / 180;
			const length = 0.5 + random();
			c.copy( b ).addScaledVector( ab.normalize(), Math.cos( angle ) * length ).addScaledVector( perpendicular, Math.sin( angle ) * length );

		}

		// rotate the vertex order so every vertex gets to be the obtuse one
		const vertices = [ a, b, c ];
		const [ v0, v1, v2 ] = [ 0, 1, 2 ].map( j => vertices[ ( j + i ) % 3 ] );
		const normal = new Triangle( v0, v1, v2 ).getNormal( new Vector3() );
		const points = [
			v0, v1, v2,
			v0.clone().lerp( v1, 0.5 ), v1.clone().lerp( v2, 0.5 ), v2.clone().lerp( v0, 0.5 ),
			v0.clone().add( v1 ).add( v2 ).divideScalar( 3 ),
		];
		points.push( ...points.map( p => p.clone().addScaledVector( normal, 0.5 ) ) );
		while ( points.length < 32 ) points.push( randomVector( 3 ) );

		points.forEach( p => cases.push( ...p.toArray(), ...v0.toArray(), ...v1.toArray(), ...v2.toArray() ) );

	}

	return cases.map( Math.fround );

}

// Opt in with BVH_WEBGPU_TESTS=1 npm test -- test/ClosestPointToTriangle.test.js.
// These tests require a real hardware adapter, with no software fallback.
describe.skipIf( ! process.env.BVH_WEBGPU_TESTS )( 'closestPointToTriangle shader functions', () => {

	const cases = generateCases();
	const count = cases.length / 12;
	const errors = [];
	let browser, server, origin;

	async function openPage( path ) {

		const page = await browser.newPage();
		page.on( 'pageerror', error => errors.push( error.message ) );
		page.on( 'console', message => {

			if ( message.type() === 'error' ) errors.push( message.text() );

		} );
		await page.goto( origin + path );
		await page.waitForFunction( () => window.ready || window.initError, { timeout: 20000 } );
		const initError = await page.evaluate( () => window.initError );
		if ( initError ) throw new Error( initError );
		return page;

	}

	// Returns the largest closest point and barycoord distances from Triangle.closestPointToPoint,
	// which the CPU queries use.
	function getMaxErrors( barycoords, points = null ) {

		const triangle = new Triangle();
		const point = new Vector3();
		const expected = new Vector3();
		const expectedBarycoord = new Vector3();
		const actual = new Vector3();
		const errors = { point: 0, barycoord: 0 };
		for ( let i = 0; i < count; i ++ ) {

			point.fromArray( cases, i * 12 );
			triangle.a.fromArray( cases, i * 12 + 3 );
			triangle.b.fromArray( cases, i * 12 + 6 );
			triangle.c.fromArray( cases, i * 12 + 9 );
			triangle.closestPointToPoint( point, expected );
			triangle.getBarycoord( expected, expectedBarycoord );

			const [ u, v, w ] = barycoords.slice( i * 3, i * 3 + 3 );
			errors.barycoord = Math.max( errors.barycoord, actual.set( u, v, w ).distanceTo( expectedBarycoord ) );

			actual.set( 0, 0, 0 ).addScaledVector( triangle.a, u ).addScaledVector( triangle.b, v ).addScaledVector( triangle.c, w );
			errors.point = Math.max( errors.point, actual.distanceTo( expected ) );
			if ( points ) errors.point = Math.max( errors.point, actual.fromArray( points, i * 3 ).distanceTo( expected ) );

		}

		return errors;

	}

	beforeAll( async () => {

		server = await createServer( { configFile: false, root: process.cwd(), server: { port: 0 } } );
		await server.listen();
		origin = `http://localhost:${ server.httpServer.address().port }`;
		browser = await puppeteer.launch( { headless: true, args: [ '--enable-unsafe-webgpu' ] } );

	}, 30000 );

	afterAll( async () => {

		await browser?.close();
		await server?.close();

	} );

	it( 'matches the CPU result in WGSL', async () => {

		const page = await openPage( '/test/webgpu/shapecast.html' );
		console.log( 'WebGPU adapter:', await page.evaluate( () => window.adapterInfo ) );
		const maxErrors = getMaxErrors( await page.evaluate( c => window.testClosestPointToTriangle( c ), cases ) );
		expect( maxErrors.point ).toBeLessThan( 1e-5 );
		expect( maxErrors.barycoord ).toBeLessThan( 1e-4 );
		expect( errors ).toEqual( [] );

	}, 30000 );

	it( 'matches the CPU result in GLSL', async () => {

		const page = await openPage( '/test/webgl/closestPointToTriangle.html' );
		console.log( 'WebGL renderer:', await page.evaluate( () => window.rendererInfo ) );
		const values = await page.evaluate( c => window.testClosestPointToTriangle( c ), cases );
		const maxErrors = getMaxErrors( values.filter( ( v, i ) => i % 6 < 3 ), values.filter( ( v, i ) => i % 6 >= 3 ) );
		expect( maxErrors.point ).toBeLessThan( 1e-5 );
		expect( maxErrors.barycoord ).toBeLessThan( 1e-4 );
		expect( errors ).toEqual( [] );

	}, 30000 );

} );
