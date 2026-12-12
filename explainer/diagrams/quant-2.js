// The node before and after, to the same scale: 64 bytes that held two children hold four.
// And the buffer of them: nodes of the same size, a fifth as many.

import { C, SAFE, group, path, rect, strip } from '../shared/draw.js';
import { NEW_NODE, OLD_NODE, text } from './_node.js';

export default function ( d ) {

	const { tl } = d;
	const H = 120, OLD = 316, NEW = 545;

	d.add( text( SAFE.x, 230, 'Four children, same size', { id: 'head', size: 52, weight: 900 } ) );

	const row = ( id, y, name, note, fill ) => group( id, [
		text( SAFE.x, y - 16, [[ name, C.ink ], [ '   ' + note, fill ]], { size: 30, weight: 700 } ),
		text( SAFE.right, y - 16, '64 bytes', { cls: 'size', size: 28, mono: true, anchor: 'end', fill: C.dim } ),
	] );

	const before = strip( SAFE.x, OLD, SAFE.w, OLD_NODE, { id: 'old', h: H } );
	const after = strip( SAFE.x, NEW, SAFE.w, NEW_NODE, { id: 'new', h: H, ticks: false } );

	d.add( row( 'old-row', OLD, 'Before', 'two children', C.warn ), before.svg );
	d.add( row( 'new-row', NEW, 'After', 'four children', C.good ), after.svg );

	// where each child is in the new node: a byte of every side, and a reference

	const chip = ( x, w, slot ) => rect( x, NEW + H - 20, w, 10, { fill: C.kids[ slot ], rx: 2 } );
	const chips = [];

	for ( let field = 2; field <= 7; field ++ ) for ( let slot = 0; slot < 4; slot ++ ) chips.push( chip( after.fieldX( field ) + 12 + slot * 22, 18, slot ) );
	for ( let slot = 0; slot < 4; slot ++ ) chips.push( chip( after.fieldX( 8 ) + slot * after.unit + 12, after.unit - 24, slot ) );
	for ( let slot = 0; slot < 4; slot ++ ) chips.push( chip( after.fieldX( 9 ) + slot * after.unit / 2 + 10, after.unit / 2 - 20, slot ) );

	d.add( group( 'chips', chips ) );

	// the whole record is inside one cache line, so it is one fetch

	d.add( group( 'line', [
		path( `M ${ SAFE.x + 3 } 714 V 730 H ${ SAFE.right - 3 } V 714`, { stroke: C.sun, sw: 3 } ),
		rect( SAFE.cx - 280, 712, 560, 36, { fill: C.ground } ),
		text( SAFE.cx, 740, 'inside one cache line · one fetch', { size: 30, weight: 700, anchor: 'middle', fill: C.sun } ),
	] ) );

	// the buffer: a mark for every so many nodes, each as large as before

	const BX = 384, CELL = 24, cells = ( count, y, fill ) => Array.from( { length: count }, ( _, i ) => rect( BX + i * CELL, y, CELL - 5, 42, { cls: 'cell', fill, 'fill-opacity': 0.3, stroke: fill, sw: 2, rx: 3 } ) );

	d.add( text( SAFE.x, 838, 'Node buffer', { id: 'buffer', size: 40, weight: 700 } ) );
	d.add( group( 'buf-old', cells( 60, 774, C.warn ) ) );
	d.add( group( 'buf-new', cells( 12, 836, C.good ) ) );
	d.add( text( BX + 12 * CELL + 28, 875, 'a fifth', { id: 'fifth', size: 52, weight: 900, fill: C.good } ) );

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#old-row, #old', 0.3, { y: 16 } );

	tl.show( '#new-row', d.cue( 'four children', - 0.3 ), { y: 16 } );
	tl.show( NEW_NODE.map( ( _, i ) => `#new-f${ i }` ).join( ', ' ), d.cue( 'four children', - 0.3 ), { stagger: 0.07, y: 16 } );
	tl.show( '#chips rect', d.cue( 'four children', 0.4 ), { stagger: 0.015 } );
	tl.pulse( '#old-row .size, #new-row .size', d.cue( 'same 64 bytes' ), { amount: 1.25 } );
	tl.pulse( '#old-f0, #old-f1', d.cue( 'used to hold two' ), { amount: 1.03 } );

	tl.pulse( '#new-row .size', d.cue( 'That size matters' ), { amount: 1.25 } );
	tl.show( '#line', d.cue( 'sits inside one cache line', - 0.2 ), { y: - 12 } );

	tl.show( '#buffer', d.cue( 'And there are' ), { x: - 24 } );
	tl.show( '#buf-old .cell', d.cue( 'And there are' ), { stagger: 0.012, duration: 0.2 } );
	tl.show( '#buf-new .cell', d.cue( 'the node buffer shrank' ), { stagger: 0.03, duration: 0.2 } );
	tl.show( '#fifth', d.cue( 'a fifth' ), { scale: 0.6 } );

}
