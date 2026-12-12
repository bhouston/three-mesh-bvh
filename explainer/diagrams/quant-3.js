// One word of the node holds a side of all four children: unpacked it is a vec4, and the distance to
// the four planes is that vec4 times a rate plus an offset. The values are those of a real node and ray.

import { build, collapse, makeScene, quantize } from '../shared/bvh2d.js';
import { C, SAFE, arrow, code, group, polygon, rect, strip } from '../shared/draw.js';
import { NEW_NODE, text } from './_node.js';

export default function ( d ) {

	const { tl } = d;

	// the node of quant-1, in its real 8 bits, and the ray of quant-1

	const packed = quantize( collapse( build( makeScene( { count: 16 } ) ) ) );
	const q = packed.children.map( ( child ) => child.qMin[ 0 ] );
	const origin = [ 0.2, 5.75 ], invDirection = 1 / Math.cos( - 6 * Math.PI / 180 );
	const rate = packed.step[ 0 ] * invDirection, offset = ( packed.origin[ 0 ] - origin[ 0 ] ) * invDirection;
	const t = q.map( ( value ) => value * rate + offset );

	d.add( text( SAFE.x, 230, 'Stored per axis', { id: 'head', size: 52, weight: 900 } ) );
	d.add( text( SAFE.x, 230, 'Four boxes at once', { id: 'head-2', size: 52, weight: 900 } ) );

	const node = strip( SAFE.x, 280, SAFE.w, NEW_NODE.map( ( { sub, ...field } ) => field ), { id: 'node', h: 96, ticks: false } );

	d.add( node.svg );

	// four columns, one per child, that every row below keeps

	const CW = 250, X0 = SAFE.cx - 2 * CW, colX = ( i ) => X0 + i * CW, mid = ( i ) => colX( i ) + CW / 2;
	const WORD = 460, WH = 160;

	d.add( polygon( [[ node.fieldX( 2 ) + 3, 376 ], [ node.fieldX( 2 ) + node.fieldW( 2 ) - 3, 376 ], [ colX( 4 ) - 5, WORD ], [ X0 + 5, WORD ]], { id: 'zoom', fill: C.bounce, 'fill-opacity': 0.1, stroke: 'none' } ) );

	d.add( group( 'word', [
		rect( X0, WORD, 4 * CW, WH, { fill: C.panel, stroke: C.bounce, sw: 3, rx: 10 } ),
		text( X0 - 28, WORD + 74, 'min x', { size: 40, weight: 700, anchor: 'end' } ),
		text( X0 - 28, WORD + 116, 'one word', { size: 26, fill: C.dim, anchor: 'end' } ),
		text( colX( 4 ) + 28, WORD + 92, '32 bits', { size: 30, fill: C.dim, mono: true } ),
	] ) );

	d.add( group( 'bytes', q.map( ( value, i ) => group( `byte${ i }`, [
		rect( colX( i ) + 8, WORD + 8, CW - 16, WH - 16, { fill: C.kids[ i ], 'fill-opacity': 0.16, stroke: C.kids[ i ], sw: 2.5, rx: 6 } ),
		text( mid( i ), WORD + 44, `child ${ i }`, { size: 24, weight: 700, fill: C.kids[ i ], anchor: 'middle' } ),
		text( mid( i ), WORD + 104, value, { size: 58, weight: 900, mono: true, anchor: 'middle' } ),
		text( mid( i ), WORD + 138, value.toString( 2 ).padStart( 8, '0' ), { size: 24, mono: true, fill: C.dim, anchor: 'middle' } ),
	], { cls: 'byte' } ) ) ) );

	d.add( group( 'unpack', q.map( ( _, i ) => group( null, [
		arrow( mid( i ) - 70, WORD + WH + 12, mid( i ) - 70, WORD + WH + 76, { stroke: C.dim } ),
		text( mid( i ) - 50, WORD + WH + 54, `>> ${ i * 8 } & 0xff`, { size: 24, mono: true, fill: C.dim } ),
	], { cls: 'shift' } ) ) ) );

	// a row of four values

	const row = ( id, y, label, values, fill ) => group( id, [
		text( X0 - 28, y + 54, label, { size: 34, weight: 700, mono: true, anchor: 'end', fill } ),
		values.map( ( value, i ) => group( null, [
			rect( colX( i ) + 8, y, CW - 16, 80, { fill: C.panel, stroke: C.kids[ i ], sw: 2.5, rx: 6 } ),
			text( mid( i ), y + 56, value, { size: 46, weight: 700, mono: true, anchor: 'middle', fill: C.kids[ i ] } ),
		], { cls: 'cell' } ) ),
	] );

	const QY = 720, UP = - 92, TY = 800;

	d.add( row( 'q', QY, 'vec4  q', q, C.ink ) );

	// what the shader does with it

	const lines = [
		'let rate   = scale * ray.invDirection;',
		'let offset = ( node.origin - ray.origin ) * ray.invDirection;',
		'let t0x = vec4f( ( vec4u( near.x ) >> SHIFTS ) & vec4u( 0xffu ) ) * rate.x + offset.x;',
		'let t1x = vec4f( ( vec4u( far.x ) >> SHIFTS ) & vec4u( 0xffu ) ) * rate.x + offset.x;',
		'// the same for y and z',
		'let t0 = max( max( t0x, t0y ), t0z );',
		'let t1 = min( min( t1x, t1y ), t1z );',
		'return select( t0, vec4f( - 1.0 ), t1 < t0 );',
	];
	const shader = code( 0, 258, lines, { id: 'code', size: 24 } ), CX = SAFE.cx - shader.w / 2;

	d.add( group( 'shader', code( CX, 258, lines, { id: 'code', size: 24 } ).svg ) );

	d.add( group( 'times', [
		text( SAFE.cx - 40, QY + UP + 136, '×  rate', { size: 44, weight: 700, mono: true, anchor: 'end', fill: C.sun } ),
	] ) );
	d.add( group( 'plus', [
		text( SAFE.cx + 40, QY + UP + 136, '+  offset', { size: 44, weight: 700, mono: true, fill: C.sun } ),
	] ) );
	d.add( text( colX( 4 ) + 28, QY + UP + 132, 'once per node', { id: 'once', size: 28, weight: 700, fill: C.sun } ) );
	d.add( row( 't', TY, 'distance', t.map( ( value ) => value.toFixed( 1 ) ), C.ink ) );

	// 1. the word and its four bytes

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#node', 0.3, { y: 16 } );

	const word = d.cue( 'one 32-bit word' );

	tl.to( NEW_NODE.map( ( _, i ) => `#node-f${ i }` ).filter( ( _, i ) => i !== 2 ).join( ', ' ), { opacity: 0.3, duration: 0.4 }, word );
	tl.pulse( '#node-f2', word, { amount: 1.15 } );
	tl.show( '#zoom', word + 0.2 );
	tl.show( '#word', word + 0.2, { y: - 20 } );
	tl.show( '#bytes .byte', d.cue( 'minimum x of all four' ), { stagger: 0.18, scale: 0.6 } );

	tl.show( '#unpack .shift', d.cue( 'Unpack that word' ), { stagger: 0.1, y: - 16 } );
	tl.show( '#q', d.cue( 'you have a vec4' ), { y: - 16 } );

	// 2. the test, on four boxes at once

	const test = d.cue( 'and the slab test' );

	tl.hide( '#head, #node, #zoom, #word, #bytes, #unpack', test );
	tl.show( '#head-2', test + 0.4, { x: - 24 } );
	tl.to( '#q', { y: UP, duration: 0.6, ease: 'power2.inOut' }, test + 0.1 );
	tl.show( '#shader', test + 0.4, { y: 16 } );
	tl.highlight( shader, 2, d.cue( 'a handful of vec4' ), 2 );
	tl.highlight( shader, 5, d.cue( 'a handful of vec4', 0.9 ), 3 );
	tl.highlight( shader, 2, d.cue( 'never convert' ) );
	tl.pulse( '#q .cell', d.cue( 'back to floats' ), { amount: 1.08 } );

	tl.pulse( '#q .cell', d.cue( 'is just q' ), { amount: 1.08 } );
	tl.show( '#times', d.cue( 'times a rate' ), { y: - 12 } );
	tl.show( '#plus', d.cue( 'plus an offset' ), { y: - 12 } );
	tl.show( '#t', d.cue( 'plus an offset', 0.5 ), { y: - 16 } );
	tl.highlight( shader, 0, d.cue( 'both are worked out' ), 2 );
	tl.show( '#once', d.cue( 'once per node' ), { x: - 16 } );

}
