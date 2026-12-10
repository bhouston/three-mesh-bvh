// What the loop carries for a ray, and what is worked out from it once, after the loop.

import { C, SAFE, arrow, circle, group, line, polygon, rect } from '../shared/draw.js';
import { badge, text } from './_leaves.js';

export default function ( d ) {

	const { tl } = d;
	const CW = 500, RX = SAFE.right - CW, ROW = 78, GAP = 12, TOP = 252;

	const rows = ( id, x, items ) => group( id, items.map( ( [ name, note, fill, mono ], i ) => group( `${ id }${ i }`, [
		rect( x, TOP + i * ( ROW + GAP ), CW, ROW, { fill, 'fill-opacity': 0.13, stroke: fill, sw: 2.5, rx: 10 } ),
		text( x + 26, TOP + i * ( ROW + GAP ) + ROW / 2 + 11, name, { size: 32, weight: 700, mono } ),
		text( x + CW - 26, TOP + i * ( ROW + GAP ) + ROW / 2 + 9, note, { size: 24, fill: C.dim, anchor: 'end', mono: ! mono } ),
	] ) ) );

	// during the loop

	d.add( text( SAFE.x, 214, 'during the loop', { id: 'loop-head', size: 40, weight: 900 } ) );

	d.add( rows( 'kept', SAFE.x, [
		[ 't', 'distance', C.bounce, true ],
		[ 'u', 'barycentric', C.sun, true ],
		[ 'v', 'barycentric', C.sun, true ],
		[ 'det', 'determinant', C.violet, true ],
		[ 'triangle', 'which one', C.dim, true ],
		[ 'object', 'in which object', C.dim, true ],
	] ) );

	// after the loop

	d.add( text( RX, 214, 'after the loop, once', { id: 'once-head', size: 40, weight: 900, fill: C.good } ) );
	d.add( arrow( SAFE.x + 330, 201, RX - 26, 201, { id: 'derive', stroke: C.good, sw: 4, head: 18 } ) );

	d.add( rows( 'made', RX, [
		[ 'normal', 'side × normalize( n )', C.good, false ],
		[ 'side', 'sign( det )', C.good, false ],
		[ 'vertex indices', 'i0, i1, i2', C.good, false ],
		[ 'barycentric', '1−u−v, u, v', C.good, false ],
	] ) );

	d.add( badge( RX, TOP + 4 * ( ROW + GAP ) + 24, '1×', 'per ray', { id: 'per-ray' } ) );

	// the hit itself: a ray into a triangle

	const A = [ 690, 800 ], B = [ 1236, 730 ], Cc = [ 930, 400 ], O = [ 672, 300 ], u = 0.36, v = 0.34;
	const e1 = [ B[ 0 ] - A[ 0 ], B[ 1 ] - A[ 1 ] ], e2 = [ Cc[ 0 ] - A[ 0 ], Cc[ 1 ] - A[ 1 ] ];
	const Q = [ A[ 0 ] + e1[ 0 ] * u, A[ 1 ] + e1[ 1 ] * u ], P = [ Q[ 0 ] + e2[ 0 ] * v, Q[ 1 ] + e2[ 1 ] * v ];
	const N = [ P[ 0 ] + 150, P[ 1 ] - 190 ];

	d.add( polygon( [ A, B, Cc ], { id: 'tri', fill: '#1c2128', stroke: C.dim, sw: 3, 'stroke-linejoin': 'round' } ) );

	d.add( group( 'uv', [
		line( A[ 0 ], A[ 1 ], Q[ 0 ], Q[ 1 ], { id: 'uv-u', stroke: C.sun, sw: 6 } ),
		line( Q[ 0 ], Q[ 1 ], P[ 0 ], P[ 1 ], { id: 'uv-v', stroke: C.sun, sw: 6, dash: '2 12' } ),
		text( ( A[ 0 ] + Q[ 0 ] ) / 2, ( A[ 1 ] + Q[ 1 ] ) / 2 + 44, 'u', { size: 34, weight: 700, fill: C.sun, mono: true, anchor: 'middle' } ),
		text( ( Q[ 0 ] + P[ 0 ] ) / 2 + 22, ( Q[ 1 ] + P[ 1 ] ) / 2 + 22, 'v', { size: 34, weight: 700, fill: C.sun, mono: true } ),
	] ) );

	d.add( group( 'ray', [
		arrow( O[ 0 ], O[ 1 ], P[ 0 ] - 8, P[ 1 ] - 9, { stroke: C.bounce, sw: 5, head: 18 } ),
		circle( O[ 0 ], O[ 1 ], 9, { fill: C.bounce } ),
	] ) );
	d.add( circle( P[ 0 ], P[ 1 ], 11, { id: 'hit', fill: C.ink, stroke: C.ground, sw: 3 } ) );
	d.add( text( ( O[ 0 ] + P[ 0 ] ) / 2 + 26, ( O[ 1 ] + P[ 1 ] ) / 2 - 14, 't', { id: 'ray-t', size: 36, weight: 700, fill: C.bounce, mono: true } ) );

	d.add( group( 'normal', [
		arrow( P[ 0 ], P[ 1 ], N[ 0 ], N[ 1 ], { stroke: C.good, sw: 5, head: 18 } ),
		text( N[ 0 ] + 14, N[ 1 ] + 4, 'normal', { size: 28, weight: 700, fill: C.good } ),
	] ) );
	d.add( text( P[ 0 ] + 62, P[ 1 ] + 8, 'front', { id: 'side', size: 28, weight: 700, fill: C.good } ) );
	d.add( group( 'indices', [
		text( A[ 0 ] - 10, A[ 1 ] + 44, 'i0', { size: 30, weight: 700, fill: C.good, mono: true } ),
		text( B[ 0 ] - 6, B[ 1 ] + 46, 'i1', { size: 30, weight: 700, fill: C.good, mono: true, anchor: 'middle' } ),
		text( Cc[ 0 ] + 20, Cc[ 1 ] + 2, 'i2', { size: 30, weight: 700, fill: C.good, mono: true } ),
		[ A, B, Cc ].map( ( p ) => circle( p[ 0 ], p[ 1 ], 8, { fill: C.good } ) ),
	] ) );

	// the story

	tl.show( '#tri', 0.2 );
	tl.show( '#ray', 0.5, { x: - 60, y: - 66, duration: 0.6 } );
	tl.show( '#hit', 1.0, { scale: 0.2 } );

	tl.show( '#loop-head', d.cue( 'Inside the loop' ), { x: - 24 } );
	tl.show( '#kept0, #ray-t', d.cue( 'the distance' ), { y: 12 } );
	tl.show( '#kept1, #kept2', d.cue( 'two barycentric' ), { y: 12, stagger: 0.25 } );
	tl.show( '#uv', d.cue( 'two barycentric', 0.1 ) );
	tl.show( '#kept3', d.cue( 'the determinant' ), { y: 12 } );
	tl.show( '#kept4, #kept5', d.cue( 'which triangle' ), { y: 12, stagger: 0.5 } );
	tl.to( '#tri', { stroke: C.ink, duration: 0.3 }, d.cue( 'which triangle' ) );

	tl.show( '#derive', d.cue( 'Everything else' ) );
	tl.show( '#once-head', d.cue( 'Everything else', 0.2 ), { x: - 24 } );
	tl.show( '#made0, #normal', d.cue( 'the normal' ), { y: 12 } );
	tl.show( '#made1, #side', d.cue( 'which side' ), { y: 12 } );
	tl.show( '#made2, #indices', d.cue( 'the vertex indices' ), { y: 12 } );
	tl.show( '#made3', d.cue( 'worked out once' ), { y: 12 } );
	tl.show( '#per-ray', d.cue( 'after the loop' ), { y: 12 } );

}
