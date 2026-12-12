// Closest point: the four ideas it inherits, and the old way of measuring, with each child box moved into
// world space, where the box of a rotated box is a looser one.

import { C, SAFE, circle, group, line, panel, path, polygon, rect } from '../shared/draw.js';
import { boxCorners, check, makeInstance, meshOf, nearestOnPolygon, text } from './_end.js';

// The instance of closest-1 and closest-2, and the point that is asked about.
export const INSTANCE = { cx: 640, cy: 565, angle: 0.45, sx: 140, sy: 70, seed: 7 };
export const QUERY = [ 850, 730 ];

export default function ( d ) {

	const { tl } = d;

	// 1. what closest point inherits

	const cardW = 408, cardH = 330, cardY = 280, cardX = ( i ) => SAFE.x + i * ( cardW + 32 );
	const k = C.kids;

	const pictures = [

		// four boxes, one test
		( x, y ) => [
			rect( x - 150, y - 62, 300, 124, { stroke: C.faint, sw: 2.5, rx: 8 } ),
			[ 0, 1, 2, 3 ].map( ( i ) => rect( x - 136 + i * 70, y - 44 + ( i % 2 ) * 18, 60, 70, { fill: k[ i ], 'fill-opacity': 0.2, stroke: k[ i ], sw: 3, rx: 5 } ) ),
		],

		// a box on a grid of 8 bits
		( x, y ) => [
			[ 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 ].map( ( i ) => line( x - 150 + i * 30, y - 62, x - 150 + i * 30, y + 58, { stroke: C.edge, sw: 2 } ) ),
			[ 0, 1, 2, 3, 4 ].map( ( i ) => line( x - 150, y - 62 + i * 30, x + 150, y - 62 + i * 30, { stroke: C.edge, sw: 2 } ) ),
			rect( x - 77, y - 20, 136, 52, { stroke: C.dim, sw: 2.5, dash: '7 7' } ),
			rect( x - 90, y - 32, 150, 90, { fill: C.sun, 'fill-opacity': 0.14, stroke: C.sun, sw: 3.5 } ),
		],

		// the nearest box first
		( x, y ) => [
			line( x - 132, y, x + 150, y, { stroke: C.bounce, sw: 2.5, dash: '3 9' } ),
			circle( x - 140, y, 9, { fill: C.bounce } ),
			[ 0, 1, 2, 3 ].map( ( i ) => [
				rect( x - 96 + i * 64, y - 34, 46, 68, { fill: C.panel, stroke: i === 0 ? C.good : C.dim, sw: 3, rx: 5 } ),
				text( x - 73 + i * 64, y + 11, i + 1, { size: 30, weight: 700, anchor: 'middle', mono: true, fill: i === 0 ? C.good : C.dim } ),
			] ),
		],

		// the loop keeps little, the result is made once
		( x, y ) => [
			[ 0, 1, 2, 3, 4 ].map( ( i ) => rect( x - 150 + i * 34, y - 18, 24, 36, { fill: C.faint, 'fill-opacity': 0.35, stroke: C.faint, sw: 2, rx: 4 } ) ),
			path( `M ${ x + 28 } ${ y } L ${ x + 62 } ${ y } M ${ x + 52 } ${ y - 10 } L ${ x + 62 } ${ y } L ${ x + 52 } ${ y + 10 }`, { stroke: C.dim, sw: 3 } ),
			rect( x + 76, y - 44, 74, 88, { fill: C.good, 'fill-opacity': 0.16, stroke: C.good, sw: 3.5, rx: 6 } ),
			[ 0, 1, 2 ].map( ( i ) => line( x + 90, y - 22 + i * 22, x + 136, y - 22 + i * 22, { stroke: C.good, sw: 3 } ) ),
		],

	];

	const names = [ 'Four-wide test', 'Quantized boxes', 'Nearest first', 'Deferred results' ];

	d.add( group( 'inherit', [
		text( SAFE.x, 230, 'Closest point inherits it all', { id: 'head-a', size: 52, weight: 900 } ),
		names.map( ( name, i ) => group( null, [
			panel( cardX( i ), cardY, cardW, cardH ),
			pictures[ i ]( cardX( i ) + cardW / 2, cardY + 135 ),
			check( cardX( i ) + cardW / 2 - name.length * 8.6 - 26, cardY + 268, 26 ),
			text( cardX( i ) + cardW / 2 + 16, cardY + 279, name, { size: 32, weight: 700, anchor: 'middle' } ),
		], { cls: 'card' } ) ),
		group( 'own', [
			rect( SAFE.x, 660, SAFE.w, 150, { fill: C.sun, 'fill-opacity': 0.12, stroke: C.sun, sw: 3, rx: 14 } ),
			text( SAFE.x + 44, 754, '+ 1', { size: 56, weight: 900, fill: C.sun, mono: true } ),
			text( SAFE.x + 190, 750, 'an idea of its own', { size: 40, weight: 700 } ),
		] ),
	] ) );

	tl.show( '#head-a', 0.3, { x: - 24 } );
	names.forEach( ( name, i ) => tl.show( `#inherit .card:nth-child(${ i + 2 })`, d.cue( [ 'the four-wide test', 'quantized boxes', 'nearest-first', 'deferred results' ][ i ] ), { y: 20 } ) );
	tl.show( '#own', d.cue( 'one idea' ), { y: 20 } );
	tl.hide( '#inherit', d.cue( 'The old code', - 0.45 ) );

	// 2. the old way: every child box, moved to world space

	const instance = makeInstance( INSTANCE ), q = QUERY;
	const tight = instance.kids.map( instance.corners ), fat = instance.kids.map( instance.aabb );
	const found = Math.min( ...instance.tris.map( ( item ) => nearestOnPolygon( q, item.points.map( instance.world ) ).d ) );
	const nearestPoint = instance.tris.map( ( item ) => nearestOnPolygon( q, item.points.map( instance.world ) ) ).find( ( hit ) => hit.d === found ).point;
	const toTight = tight.map( ( points ) => nearestOnPolygon( q, points ) ), toFat = fat.map( ( box ) => nearestOnPolygon( q, boxCorners( box ) ) );
	const wasted = instance.kids.map( ( kid, i ) => toFat[ i ].d < found && toTight[ i ].d > found );
	const areaTight = instance.kids.reduce( ( sum, kid ) => sum + ( kid.max[ 0 ] - kid.min[ 0 ] ) * ( kid.max[ 1 ] - kid.min[ 1 ] ) * instance.sx * instance.sy, 0 );
	const looser = fat.reduce( ( sum, box ) => sum + box.w * box.h, 0 ) / areaTight;

	if ( instance.kids.length !== 4 || wasted.filter( Boolean ).length !== 1 || Math.abs( looser - 2 ) > 0.25 ) throw new Error( 'closest-1: the example no longer shows one wasted visit and boxes of twice the size.' );

	const bad = wasted.indexOf( true );
	const noteX = 1260;

	d.add( group( 'old', [

		text( SAFE.x, 230, [ 'Before: ', [ 'every box moved to world space', C.warn ]], { id: 'head-b', size: 52, weight: 900 } ),

		group( 'fat', fat.map( ( box, i ) => rect( box.x, box.y, box.w, box.h, { cls: 'fat', fill: k[ i ], 'fill-opacity': 0.13, stroke: k[ i ], sw: 4, rx: 3 } ) ) ),
		group( 'mesh', meshOf( instance ) ),
		group( 'tight', tight.map( ( points, i ) => polygon( points, { cls: 'tight', fill: k[ i ], 'fill-opacity': 0.1, stroke: k[ i ], sw: 4, 'stroke-linejoin': 'round' } ) ) ),

		group( 'reach', [
			circle( q[ 0 ], q[ 1 ], found, { fill: C.bounce, 'fill-opacity': 0.05, stroke: C.bounce, sw: 2.5, dash: '4 10' } ),
			line( q[ 0 ], q[ 1 ], nearestPoint[ 0 ], nearestPoint[ 1 ], { stroke: C.bounce, sw: 4 } ),
			circle( nearestPoint[ 0 ], nearestPoint[ 1 ], 7, { fill: C.bounce } ),
			text( q[ 0 ], q[ 1 ] + found - 26, 'closest so far', { size: 24, fill: C.bounce, anchor: 'middle' } ),
		] ),
		group( 'gaps', toFat.map( ( hit, i ) => hit.d === 0 || i === bad ? '' : line( q[ 0 ], q[ 1 ], hit.point[ 0 ], hit.point[ 1 ], { cls: 'gap', stroke: k[ i ], sw: 3, dash: '3 8' } ) ) ),
		group( 'bad', [
			rect( fat[ bad ].x, fat[ bad ].y, fat[ bad ].w, fat[ bad ].h, { stroke: C.warn, sw: 7, rx: 3 } ),
			line( q[ 0 ], q[ 1 ], toFat[ bad ].point[ 0 ], toFat[ bad ].point[ 1 ], { stroke: C.warn, sw: 4 } ),
		] ),
		group( 'query', [
			circle( q[ 0 ], q[ 1 ], 13, { fill: C.bounce, stroke: C.ground, sw: 4 } ),
			text( q[ 0 ] + 24, q[ 1 ] - 16, 'query point', { size: 26, weight: 700, fill: C.bounce } ),
		] ),

		// what the picture says, at the right

		group( 'key', [
			polygon( [[ noteX + 4, 322 ], [ noteX + 50, 306 ], [ noteX + 58, 328 ], [ noteX + 12, 344 ]], { fill: 'none', stroke: C.ink, sw: 3.5, 'stroke-linejoin': 'round' } ),
			text( noteX + 84, 336, 'child box, object space', { size: 28 } ),
		] ),
		group( 'key-world', [
			rect( noteX + 2, 372, 58, 40, { fill: C.ink, 'fill-opacity': 0.13, stroke: C.ink, sw: 3.5, rx: 3 } ),
			text( noteX + 84, 402, 'its box in world space', { size: 28 } ),
		] ),
		group( 'loose', [
			text( noteX, 536, `${ Math.round( looser ) }×`, { size: 96, weight: 700, fill: C.warn } ),
			text( noteX + 150, 500, 'the area', { size: 34, weight: 700 } ),
			text( noteX + 150, 538, 'bigger, looser', { size: 28, fill: C.dim } ),
		] ),
		group( 'visit', [
			rect( noteX, 590, 44, 44, { stroke: C.warn, sw: 6, rx: 3 } ),
			text( noteX + 68, 610, 'Visited for nothing', { size: 34, weight: 700, fill: C.warn } ),
			text( noteX + 68, 650, 'its own box is out of reach', { size: 26, fill: C.dim } ),
		] ),
		group( 'pay', [
			text( noteX, 746, '+ a transform', { size: 34, weight: 700, fill: C.warn } ),
			text( noteX, 786, 'at every node', { size: 28, fill: C.dim } ),
		] ),

	] ) );

	tl.show( '#head-b', d.cue( 'The old code', - 0.1 ), { x: - 24 } );
	tl.show( '#mesh', d.cue( 'The old code' ) );
	tl.show( '#tight .tight', d.cue( 'each child box' ), { stagger: 0.12 } );
	tl.show( '#key', d.cue( 'each child box', 0.2 ), { x: 24 } );

	tl.show( '#fat .fat', d.cue( 'transformed it' ), { stagger: 0.18, scale: 0.85 } );
	tl.to( '#tight .tight', { strokeWidth: 2.5, fillOpacity: 0, strokeDasharray: '7 6', duration: 0.5 }, d.cue( 'transformed it', 0.3 ) );
	tl.show( '#key-world', d.cue( 'world space' ), { x: 24 } );

	tl.show( '#query', d.cue( 'measured the distance' ), { scale: 0.4 } );
	tl.show( '#gaps .gap', d.cue( 'measured the distance', 0.3 ), { stagger: 0.12 } );

	tl.show( '#loose', d.cue( 'A rotated box' ), { x: 24 } );
	tl.pulse( '#fat .fat', d.cue( 'bigger, looser' ), { amount: 1.04 } );

	tl.show( '#reach', d.cue( 'so you visit', - 0.5 ) );
	tl.hide( '#gaps', d.cue( 'so you visit', - 0.5 ) );
	tl.show( '#bad', d.cue( 'so you visit' ) );
	tl.show( '#visit', d.cue( 'so you visit', 0.2 ), { x: 24 } );
	tl.show( '#pay', d.cue( 'you pay for the transform' ), { x: 24 } );

}
