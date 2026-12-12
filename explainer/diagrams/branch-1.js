// The branch that went: a ray parallel to an axis divides by zero in the slab test. The reciprocal is clamped
// to ±1e18 instead, and the two slab distances then give the answer of the special case by themselves.

import { C, arrow, circle, code, group, line, rect } from '../shared/draw.js';
import { key, warp } from './_gpu.js';
import { badge, text } from './_leaves.js';

export default function ( d ) {

	const { tl } = d;
	const L = 96, W = 960; // the column of code
	const R = 1100, RR = 1824; // the column of pictures

	// the slab test, on one axis

	d.add( group( 'formula', [
		text( L, 226, 't = ( side − origin ) / ', { size: 38, mono: true, weight: 700 } ),
		text( L + 24 * 38 * 0.6, 226, 'direction', { id: 'f-dir', size: 38, mono: true, weight: 700, fill: C.sun } ),
		text( L + 24 * 38 * 0.6, 226, [[ '0', C.warn ]], { id: 'f-zero', size: 38, mono: true, weight: 900 } ),
	] ) );

	// before: the special case

	const before = code( L, 262, [
		'let parallel = ray.direction == vec3f( 0.0 );',
		'if ( any( parallel & ( ( ray.origin < boundsMin )',
		'                     | ( ray.origin > boundsMax ) ) ) ) {',
		'    return - 1.0;',
		'}',
		'let invDir = 1.0 / select( ray.direction, vec3f( 1.0 ), parallel );',
	], { id: 'before', size: 22, w: W, title: 'before' } );

	d.add( group( 'before-all', [
		before.svg,
		rect( L + 10, before.lineY( 1 ) - 2, W - 20, before.lineH * 4, { id: 'before-branch', fill: C.warn, 'fill-opacity': 0.16, stroke: C.warn, sw: 2, rx: 6 } ),
		text( L + W - 28, 306, 'a branch in every box test', { id: 'before-tag', size: 24, weight: 700, fill: C.warn, anchor: 'end' } ),
	] ) );

	// after: the clamp

	const after = code( L, 578, [
		'const MAX_INV = 1e18;',
		'ray.invDirection = clamp(',
		'    select( 1.0 / select( direction, vec3f( 1.0 ), parallel ),',
		'            vec3f( MAX_INV ), parallel ),',
		'    vec3f( - MAX_INV ), vec3f( MAX_INV ) );',
	], { id: 'after', size: 22, w: W, title: 'after' } );

	d.add( after.svg );
	d.add( text( L + W - 28, 622, '1 / 0  →  ± 10¹⁸', { id: 'after-tag', size: 26, weight: 700, fill: C.good, anchor: 'end', mono: true } ) );

	// the picture: a box, its slab on y, and two rays parallel to x

	const box = { x: 1400, y: 300, w: 230, h: 130 }, rayX0 = 1180, rayX1 = 1730, outY = 222, inY = box.y + box.h / 2;

	d.add( group( 'slab', [
		rect( R, box.y, RR - R, box.h, { fill: C.sun, 'fill-opacity': 0.07 } ),
		line( R, box.y, RR, box.y, { stroke: C.sun, sw: 2, dash: '8 8', opacity: 0.7 } ),
		line( R, box.y + box.h, RR, box.y + box.h, { stroke: C.sun, sw: 2, dash: '8 8', opacity: 0.7 } ),
		text( RR - 8, box.y + box.h - 14, 'y slab', { size: 24, fill: C.sun, anchor: 'end' } ),
	] ) );

	d.add( rect( box.x, box.y, box.w, box.h, { id: 'box', fill: C.panel, stroke: C.ink, sw: 3, rx: 4 } ) );

	d.add( group( 'ray-out', [
		arrow( rayX0, outY, rayX1, outY, { stroke: C.bounce, sw: 4 } ),
		circle( rayX0, outY, 8, { fill: C.bounce } ),
	] ) );
	d.add( text( rayX0, outY - 22, 'direction.y = 0', { id: 'zero-note', size: 26, fill: C.bounce, mono: true } ) );
	d.add( text( rayX1 + 16, outY + 10, 'miss', { id: 'out-miss', size: 28, weight: 700, fill: C.warn } ) );

	d.add( group( 'ray-in', [
		arrow( rayX0, inY, rayX1, inY, { stroke: C.bounce, sw: 4 } ),
		circle( rayX0, inY, 8, { fill: C.bounce } ),
		circle( box.x, inY, 9, { fill: C.good } ),
	] ) );

	d.add( text( rayX0 - 14, outY + 46, 'outside', { id: 'out-note', size: 24, fill: C.dim } ) );
	d.add( text( rayX0 - 14, inY - 22, 'inside', { id: 'in-note', size: 24, fill: C.dim } ) );

	// the two slab distances of the parallel axis, on a line of t

	const X0 = 1130, X1 = 1794, ZERO = ( X0 + X1 ) / 2, MAXT = ZERO + 110;

	const axis = ( id, y, title, result, fill, dots, bar ) => [
		bar ? line( dots[ 0 ], y, dots[ 1 ], y, { id: `${ id }-bar`, stroke: C.sun, sw: 16, opacity: 0.35, 'stroke-linecap': 'butt' } ) : '',
		group( `${ id }-axis`, [
			text( X0, y - 40, title, { size: 26, weight: 700 } ),
			line( X0, y, X1, y, { stroke: C.faint, sw: 3 } ),
			line( ZERO, y - 10, ZERO, y + 10, { stroke: C.dim, sw: 3 } ),
			line( ZERO, y, MAXT, y, { stroke: C.bounce, sw: 8 } ),
			text( ZERO, y + 36, '0', { size: 22, fill: C.dim, anchor: 'middle', mono: true } ),
			text( ( ZERO + MAXT ) / 2 + 14, y + 36, 'the ray', { size: 22, fill: C.bounce } ),
			text( X0, y + 36, '− 10¹⁸', { size: 22, fill: C.dim, mono: true } ),
			text( X1, y + 36, '+ 10¹⁸', { size: 22, fill: C.dim, anchor: 'end', mono: true } ),
		] ),
		group( `${ id }-dots`, dots.map( ( x ) => circle( x, y, 11, { cls: 'dot', fill: C.sun, stroke: C.ground, sw: 3 } ) ) ),
		text( X1, y - 40, result, { id: `${ id }-result`, size: 28, weight: 900, fill, anchor: 'end' } ),
	];

	d.add( axis( 'out', 596, 'outside: same sign', 'miss', C.warn, [ X0 + 12, X0 + 44 ], false ) );
	d.add( axis( 'in', 728, 'inside: opposite signs', 'no limit', C.good, [ X0 + 12, X1 - 12 ], true ) );

	d.add( badge( R + 30, 806, '0', 'branches in the box test', { id: 'badge' } ) );

	// what the branch costs a warp: the few threads with a parallel ray take it, and the others wait for them

	const FEW = [ 3, 9, 12 ];

	d.add( group( 'waits', [
		warp( R + 20, 560, RR - R - 30, 180, { id: 'warp', idle: ( lane, step ) => step === 2 && ! FEW.includes( lane ) } ),
		key( RR - 330, 534, C.good, 'working' ), key( RR - 150, 534, C.warn, 'waiting', { idle: true } ),
		text( R + 10, 800, 'a few branch, the rest wait', { size: 30, weight: 700, fill: C.warn } ),
	] ) );

	// the story

	tl.show( '#formula', 0.3, { x: - 24 } );
	tl.set( '#f-zero', { opacity: 0 }, 0 );
	tl.show( '#slab, #box', 0.5 );

	tl.show( '#ray-out', d.cue( 'exactly parallel' ), { x: - 40 } );
	tl.show( '#zero-note', d.cue( 'exactly parallel', 0.3 ) );
	tl.hide( '#f-dir', d.cue( 'divide by zero', - 0.1 ), { duration: 0.15 } );
	tl.to( '#f-zero', { opacity: 1, duration: 0.2 }, d.cue( 'divide by zero' ) );
	tl.pulse( '#f-zero', d.cue( 'divide by zero', 0.2 ), { amount: 1.5 } );

	tl.show( '#before', d.cue( 'the old code had' ), { y: 16 } );
	tl.show( '#before-branch', d.cue( 'a special case' ) );
	tl.show( '#before-tag', d.cue( 'a branch inside' ), { x: 24 } );

	tl.show( '#waits', d.cue( 'And when only a few', - 0.1 ), { y: 16 } );
	tl.show( '#warp-grid .step', d.cue( 'And when only a few', 0.1 ), { stagger: 0.3, duration: 0.25 } );
	tl.pulse( '#warp-grid .idle', d.cue( 'waits for them' ), { amount: 1.2 } );
	tl.hide( '#waits', d.cue( 'enormous distances', - 0.5 ) );

	tl.to( '#before-all', { opacity: 0.4, duration: 0.4 }, d.cue( 'The fix is' ) );
	tl.show( '#after', d.cue( 'The fix is' ), { y: 16 } );
	tl.highlight( after, 1, d.cue( 'clamp the reciprocal' ), 4 );
	tl.highlight( after, 0, d.cue( 'plus or minus' ) );
	tl.show( '#after-tag', d.cue( 'plus or minus', 0.2 ), { x: 24 } );
	tl.highlight( after, null, d.cue( 'enormous distances', 1.2 ) );

	tl.show( '#out-axis', d.cue( 'enormous distances' ), { y: 12 } );
	tl.show( '#out-note', d.cue( 'outside that slab' ) );
	tl.pulse( '#ray-out', d.cue( 'outside that slab' ), { amount: 1.04 } );
	tl.show( '#out-dots .dot', d.cue( 'same sign', - 0.4 ), { stagger: 0.2, scale: 0.2 } );
	tl.show( '#out-result, #out-miss', d.cue( 'the box is missed' ) );

	tl.show( '#ray-in', d.cue( "If it's inside" ), { x: - 40 } );
	tl.show( '#in-note', d.cue( "If it's inside", 0.2 ) );
	tl.show( '#in-axis', d.cue( "If it's inside", 0.2 ), { y: 12 } );
	tl.show( '#in-dots .dot', d.cue( 'opposite signs', - 0.4 ), { stagger: 0.2, scale: 0.2 } );
	tl.show( '#in-bar', d.cue( "doesn't limit anything", - 0.3 ) );
	tl.show( '#in-result', d.cue( "doesn't limit anything" ) );

	tl.show( '#badge', d.cue( 'Same answer' ), { y: 16 } );

}
