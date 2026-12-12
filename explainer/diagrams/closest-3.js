// The scene of 103 instances of one mesh, asked for the closest point from many places: 50% faster.

import { random } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, polygon } from '../shared/draw.js';
import { nearestOnPolygon, text } from './_end.js';

export default function ( d ) {

	const { tl } = d, rand = random( 11 );

	// one small mesh: a ring of points and a point inside, as a fan of triangles
	const ring = [[ 34, 0 ], [ 20, 24 ], [ - 8, 32 ], [ - 34, 12 ], [ - 30, - 16 ], [ - 6, - 30 ], [ 22, - 22 ]], hub = [ 4, 2 ];

	// 17 by 7 places, less the 16 in the middle where the number stands: 103
	const cols = 17, rows = 7, pitchX = SAFE.w / cols, pitchY = 690 / rows, top = 196;
	const hole = ( col, row ) => col >= 6 && col <= 9 && row >= 2 && row <= 5;
	const instances = [];

	for ( let row = 0; row < rows; row ++ ) for ( let col = 0; col < cols; col ++ ) {

		const angle = rand() * Math.PI * 2, sx = 0.75 + rand() * 0.5, sy = 0.75 + rand() * 0.5, jx = ( rand() - 0.5 ) * 26, jy = ( rand() - 0.5 ) * 22;

		if ( hole( col, row ) ) continue;

		const cx = SAFE.x + ( col + 0.5 ) * pitchX + jx, cy = top + ( row + 0.5 ) * pitchY + jy, cos = Math.cos( angle ), sin = Math.sin( angle );
		const place = ( [ x, y ] ) => [ cx + x * sx * cos - y * sy * sin, cy + x * sx * sin + y * sy * cos ];

		instances.push( { ring: ring.map( place ), hub: place( hub ) } );

	}

	if ( instances.length !== 103 ) throw new Error( 'closest-3: the scene has 103 instances.' );

	d.add( group( 'field', instances.map( ( { ring, hub } ) => group( null, ring.map( ( point, i ) => polygon( [ hub, point, ring[ ( i + 1 ) % ring.length ] ], { fill: i % 2 ? '#3a424c' : '#454e59', stroke: C.dim, sw: 1.2, 'stroke-linejoin': 'round' } ) ), { cls: 'one' } ) ) ) );

	// points between the instances, each with the nearest point of the scene

	const queries = [];

	for ( let row = 0; row <= rows; row ++ ) for ( let col = 0; col <= cols; col ++ ) {

		const q = [ SAFE.x + col * pitchX + ( rand() - 0.5 ) * 30, top + row * pitchY + ( rand() - 0.5 ) * 30 ], keep = rand() < 0.6;
		const inHole = col >= 6 && col <= 10 && row >= 2 && row <= 6;

		if ( ! keep || inHole || q[ 0 ] < SAFE.x + 8 || q[ 0 ] > SAFE.right - 8 || q[ 1 ] < top + 4 || q[ 1 ] > 884 ) continue;

		const hit = instances.map( ( { ring } ) => nearestOnPolygon( q, ring ) ).reduce( ( a, b ) => b.d < a.d ? b : a );
		if ( hit.d > 12 ) queries.push( { q, hit } );

	}

	d.add( group( 'queries', queries.map( ( { q, hit } ) => group( null, [
		line( q[ 0 ], q[ 1 ], hit.point[ 0 ], hit.point[ 1 ], { stroke: C.bounce, sw: 3.5 } ),
		circle( hit.point[ 0 ], hit.point[ 1 ], 4.5, { fill: C.ground, stroke: C.bounce, sw: 2.5 } ),
		circle( q[ 0 ], q[ 1 ], 7.5, { fill: C.bounce, stroke: C.ground, sw: 2.5 } ),
	], { cls: 'query' } ) ) ) );

	const hx = SAFE.x + 6 * pitchX, hy = top + 2 * pitchY, hw = 4 * pitchX, hh = 4 * pitchY;

	d.add( group( 'gain', [
		text( hx + hw / 2, hy + hh / 2 + 34, '+50%', { size: 132, weight: 900, fill: C.good, anchor: 'middle' } ),
		text( hx + hw / 2, hy + hh / 2 + 96, 'closest point', { size: 34, weight: 700, anchor: 'middle' } ),
	] ) );
	d.add( text( hx + hw / 2, hy + 84, '103 instances', { id: 'count', size: 34, weight: 700, fill: C.dim, anchor: 'middle' } ) );

	tl.show( '#field .one', 0.1, { stagger: 0.006, scale: 0.5, duration: 0.3 } );
	tl.show( '#count', d.cue( '103 instances', - 0.2 ) );
	tl.show( '#queries .query', d.cue( 'closest-point queries', - 0.2 ), { stagger: 0.02, duration: 0.3 } );
	tl.show( '#gain', d.cue( '50 percent', - 0.2 ), { scale: 0.7 } );

}
