import { AVERAGE, CENTER, getBVHExtremes, SAH } from 'three-mesh-bvh';
import { Vector3, Quaternion, Euler, Triangle } from 'three';

// https://stackoverflow.com/questions/3062746/special-simple-random-number-generator
let _seed = null;
export function setSeed( seed ) {

	_seed = seed;

}

export function random() {

	if ( _seed === null ) throw new Error();

	const a = 1103515245;
	const c = 12345;
	const m = 2e31;

	_seed = ( a * _seed + c ) % m;
	return _seed / m;

}

// Returns the max tree depth of the BVH
export function getMaxDepth( bvh ) {

	return getBVHExtremes( bvh )[ 0 ].depth.max;

}

export function setRandomVector( vector, length ) {

	vector
		.set(
			Math.random() - 0.5,
			Math.random() - 0.5,
			Math.random() - 0.5
		)
		.normalize()
		.multiplyScalar( length );

	return vector;

}

export function getRandomOrientation( matrix, range ) {

	const pos = new Vector3();
	const quat = new Quaternion();
	const sca = new Vector3( 1, 1, 1 );

	setRandomVector( pos, range );
	quat.setFromEuler( new Euler( Math.random() * 180, Math.random() * 180, Math.random() * 180 ) );
	matrix.compose( pos, quat, sca );
	return matrix;

}

export function randomizeObjectTransform( target, uniformScale = false ) {

	target.rotation.x = random() * 10;
	target.rotation.y = random() * 10;
	target.rotation.z = random() * 10;

	target.position.x = random();
	target.position.y = random();
	target.position.z = random();

	if ( uniformScale ) {

		target.scale.setScalar( random() );

	} else {

		target.scale.x = random();
		target.scale.y = random();
		target.scale.z = random();

	}

	target.updateMatrixWorld( true );

}

export function runTestMatrix( optionsMatrix = {}, cb ) {

	// Import strategy constants lazily to avoid circular dependencies
	// These will be available when the test actually runs
	const options = {
		strategy: [ CENTER, SAH, AVERAGE ],
		indirect: [ false, true ],
		useSharedArrayBuffer: [ false ],
		setBoundingBox: [ true ],
		targetLeafSize: [ 10 ],
		maxDepth: [ 40 ],
		...optionsMatrix,
	};

	traverse( Object.keys( options ) );

	function traverse( remainingKeys, state = {} ) {

		const description = Object
			.entries( state )
			.map( ( [ key, value ] ) => {

				if ( value?.name ) {

					value = value.name;

				}

				return `${ key }: ${ value }`;

			} )
			.join( ', ' );

		if ( remainingKeys.length === 0 ) {

			cb( description, { ...state } );
			return;

		}

		let values;
		const key = remainingKeys.pop();
		if ( Array.isArray( options[ key ] ) ) {

			values = options[ key ];

		} else {

			values = [ options[ key ] ];

		}

		for ( let i = 0, l = values.length; i < l; i ++ ) {

			const value = values[ i ];
			const newState = { ...state, [ key ]: value };
			traverse( [ ...remainingKeys ], newState );

		}

	}

}

// Returns the cases for testing the "closestPointToTriangle" shader functions as 12 floats per case: the
// point, then the three triangle vertices. Every triangle is queried at its vertices, edge midpoints and
// centroid, and at random points around it, in and out of its plane.
export function generateClosestPointToTriangleCases() {

	setSeed( 1 );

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
			c.copy( b )
				.addScaledVector( ab.normalize(), Math.cos( angle ) * length )
				.addScaledVector( perpendicular, Math.sin( angle ) * length );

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

// Returns the largest closest point and barycoord distances from Triangle.closestPointToPoint, which the
// CPU queries use. "barycoords" and the optional "points" hold 3 floats per case.
export function getClosestPointToTriangleErrors( cases, barycoords, points = null ) {

	const triangle = new Triangle();
	const point = new Vector3();
	const expected = new Vector3();
	const expectedBarycoord = new Vector3();
	const actual = new Vector3();
	const errors = { point: 0, barycoord: 0 };
	for ( let i = 0, l = cases.length / 12; i < l; i ++ ) {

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
