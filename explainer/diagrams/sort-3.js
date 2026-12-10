// The stack before and after, for the ray of sort-1: two entries pushed and one popped at every node, against
// one word that holds the node and the slots still to visit. Then what the three ideas came to.

import { build, collapse, makeScene, ray, traceBinary, traceWide } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, path, polygon, rect, strip } from '../shared/draw.js';
import { text } from './_node.js';

export default function ( d ) {

	const { tl } = d;

	const binary = build( makeScene( { count: 40, seed: 2 } ), { targetLeafSize: 2 } );
	const aim = ray( [ 15.7, 0.5 ], [ Math.cos( 150 * Math.PI / 180 ), Math.sin( 150 * Math.PI / 180 ) ] );
	const old = traceBinary( binary, aim ).steps.slice( 0, 2 ), now = traceWide( collapse( binary ), aim ).steps;

	// before: the first two nodes each push their far child and their near one, which is popped at once
	const rounds = old.map( ( step ) => step.first === 'left' ? [ step.node.right.id, step.node.left.id ] : [ step.node.left.id, step.node.right.id ] );

	// after: the words on the stack once two nodes are tested, and the top one when its next child is taken
	const words = now[ 1 ].stack, top = words.at( - 1 ), taken = now[ 3 ].stack.at( - 1 ), entered = now[ 1 ].sorted[ 0 ];

	if ( old.some( ( step ) => step.left < 0 || step.right < 0 ) || words.length !== 2 || top.slots.length !== 2 || taken.node !== top.node || taken.slots.length !== 1 ) throw new Error( 'sort-3: the traces are not the ones drawn.' );

	d.add( text( SAFE.x, 230, 'The stack', { id: 'head', size: 52, weight: 900 } ) );

	// two stacks, drawn alike

	const WW = 560, WY = 322, WB = 610, EH = 60, slotY = ( k ) => WB - 10 - EH - k * ( EH + 8 );
	const OLD = SAFE.x, NEW = 780;

	const well = ( id, x, title, fill ) => group( id, [
		text( x, WY - 22, title, { size: 40, weight: 700, fill } ),
		path( `M ${ x } ${ WY } L ${ x } ${ WB } L ${ x + WW } ${ WB } L ${ x + WW } ${ WY }`, { stroke: C.faint, sw: 3 } ),
	] );

	const note = ( id, x, big, fill ) => text( x + WW, WY - 22, [[ big, fill ], [ '  per node', C.dim ]], { id, size: 32, weight: 700, anchor: 'end' } );

	const chip = ( cx, cy, slot, size = 40 ) => group( null, [
		rect( cx - size / 2, cy - size / 2, size, size, { fill: C.kids[ slot ], rx: size * 0.2 } ),
		text( cx, cy + size * 0.27, slot, { size: size * 0.72, weight: 900, mono: true, anchor: 'middle', fill: C.ground } ),
	] );

	const SY = 716, SH = 104, CY = SY + SH / 2;

	d.add( polygon( [[ NEW + 10, slotY( 1 ) + EH ], [ NEW + WW - 10, slotY( 1 ) + EH ], [ NEW + WW - 10, WB + 6 ], [ SAFE.right, SY - 34 ], [ SAFE.x, SY - 34 ], [ NEW + 10, WB + 6 ]], { id: 'zoom', fill: C.good, 'fill-opacity': 0.07 } ) );
	d.add( well( 'old', OLD, 'Before', C.warn ), note( 'old-note', OLD, '2 pushes, 1 pop', C.warn ) );

	d.add( group( 'old-entries', rounds.flatMap( ( [ far, near ], round ) => [[ far, round, false ], [ near, round + 1, true ]] ).map( ( [ id, k, popped ] ) => group( `e${ id }`, [
		rect( OLD + 10, slotY( k ), WW - 20, EH, { fill: C.panel, stroke: popped ? C.warn : C.dim, sw: 3, rx: 8 } ),
		text( OLD + WW / 2, slotY( k ) + 41, `node ${ id }`, { size: 30, weight: 700, mono: true, anchor: 'middle', fill: popped ? C.warn : C.ink } ),
	] ) ) ) );

	d.add( well( 'new', NEW, 'After', C.good ), note( 'new-note', NEW, '1 push', C.good ) );

	const word = ( id, k, entry, slots ) => group( id, [
		rect( NEW + 10, slotY( k ), WW - 20, EH, { fill: C.panel, stroke: k === 1 ? C.good : C.dim, sw: 3, rx: 8 } ),
		text( NEW + 30, slotY( k ) + 41, `node ${ entry.node }`, { size: 30, weight: 700, mono: true } ),
		group( null, slots.map( ( slot, i ) => chip( NEW + WW - 44 - ( slots.length - 1 - i ) * 48, slotY( k ) + EH / 2, slot ) ), { cls: 'slots' } ),
	] );

	d.add( word( 'w0', 0, words[ 0 ], words[ 0 ].slots ), word( 'w1', 1, top, top.slots ) );
	d.add( group( 'w1-taken', [
		rect( NEW + WW - 170, slotY( 1 ) + 6, 150, EH - 12, { fill: C.panel } ),
		chip( NEW + WW - 44, slotY( 1 ) + EH / 2, taken.slots[ 0 ] ),
	] ) );

	// the top word, bit by bit and to scale

	const bits = strip( SAFE.x, SY, SAFE.w, [
		{ n: 24, label: `node ${ top.node }`, sub: 'node index', color: C.good },
		{ n: 2, sub: '4th', color: C.faint },
		{ n: 2, sub: '3rd', color: C.dim },
		{ n: 2, sub: 'next', color: C.ink },
		{ n: 2, sub: 'count − 1', color: C.sun },
	], { id: 'bits', h: SH, ticks: false, size: 34 } );
	const fieldMid = ( i ) => bits.fieldX( i ) + bits.fieldW( i ) / 2;

	d.add( bits.svg );
	d.add( group( 'ruler', [[ SAFE.x + 4, '31', 'start' ], [ bits.fieldX( 1 ) - 6, '8', 'end' ], ...[ '7 6', '5 4', '3 2', '1 0' ].map( ( label, i ) => [ fieldMid( i + 1 ), label, 'middle' ] ) ].map( ( [ x, label, anchor ] ) => text( x, SY - 10, label, { size: 22, mono: true, fill: C.dim, anchor } ) ) ) );

	// the slots in it: slots[ 0 ] is the next, in bits 3 and 2
	d.add( group( 'in-word', top.slots.map( ( slot, i ) => group( `s${ i }`, chip( fieldMid( 3 - i ), CY, slot, 64 ) ) ) ) );
	d.add( text( fieldMid( 4 ), CY + 16, top.slots.length - 1, { id: 'count', size: 46, weight: 900, mono: true, anchor: 'middle' } ) );
	d.add( text( fieldMid( 4 ), CY + 16, taken.slots.length - 1, { id: 'count-taken', size: 46, weight: 900, mono: true, anchor: 'middle' } ) );

	// the child the loop is in: the nearest at first, without a push

	const EX = fieldMid( 3 ), EY = WY + 190;

	d.add( group( 'in', [
		rect( EX - 62, EY - 62, 124, 124, { stroke: C.bounce, sw: 3, rx: 14, dash: '8 8' } ),
		text( EX, EY - 82, 'in child', { size: 28, weight: 700, anchor: 'middle', fill: C.bounce } ),
	] ) );
	d.add( group( 'nearest', chip( EX, EY, entered, 64 ) ) );

	// what the three ideas came to

	const badge = ( id, cx, big, small, label, fill ) => group( id, [
		circle( cx, 500, 200, { fill, 'fill-opacity': 0.12, stroke: fill, sw: 6 } ),
		text( cx, 528, big, { size: 150, weight: 900, anchor: 'middle', fill } ),
		text( cx, 606, small, { size: 44, weight: 700, anchor: 'middle', fill } ),
		text( cx, 772, label, { size: 40, weight: 700, anchor: 'middle' } ),
	] );

	d.add( group( 'results', [
		badge( 'fast', 640, '20%', 'faster', 'ray queries', C.good ),
		badge( 'small', 1280, '1/5', 'the size', 'node buffer', C.sun ),
	] ) );

	// and the idea that comes back in the graveyard

	const TX = 1620, TY = 330, TW = 280, TH = 380;

	d.add( group( 'tomb', [
		path( `M ${ TX - TW / 2 } ${ TY + TH } L ${ TX - TW / 2 } ${ TY + TW / 2 } A ${ TW / 2 } ${ TW / 2 } 0 0 1 ${ TX + TW / 2 } ${ TY + TW / 2 } L ${ TX + TW / 2 } ${ TY + TH } Z`, { fill: C.panel, stroke: C.faint, sw: 4 } ),
		line( TX - TW / 2 - 50, TY + TH, TX + TW / 2 + 50, TY + TH, { stroke: C.faint, sw: 4 } ),
		[ 'distance', 'ordering' ].map( ( content, i ) => text( TX, TY + 150 + i * 42, content, { size: 34, weight: 700, anchor: 'middle', fill: C.dim } ) ),
		[ 'on the', 'binary tree' ].map( ( content, i ) => text( TX, TY + 256 + i * 36, content, { size: 28, anchor: 'middle', fill: C.dim } ) ),
	] ) );
	d.add( text( TX, TY + TH + 62, 'the graveyard', { id: 'yard', size: 34, weight: 700, anchor: 'middle', fill: C.dim } ) );

	// 1. before: push, push, pop

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#old', d.cue( 'The old code', - 0.3 ) );

	const pushed = d.cue( 'pushed both children' ), popped = d.cue( 'then popped the nearer' );

	tl.show( `#e${ rounds[ 0 ][ 0 ] }, #e${ rounds[ 0 ][ 1 ] }`, pushed, { stagger: 0.35, y: - 50 } );
	tl.to( `#e${ rounds[ 0 ][ 1 ] }`, { x: 120, opacity: 0, duration: 0.45, ease: 'power2.in' }, popped );
	tl.show( `#e${ rounds[ 1 ][ 0 ] }, #e${ rounds[ 1 ][ 1 ] }`, popped + 0.7, { stagger: 0.25, y: - 50, duration: 0.3 } );
	tl.to( `#e${ rounds[ 1 ][ 1 ] }`, { x: 120, opacity: 0, duration: 0.4, ease: 'power2.in' }, popped + 1.6 );
	tl.show( '#old-note', popped + 0.3 );

	// 2. after: one word, and what is in it

	const one = d.cue( 'Now we push one word' );

	tl.show( '#new', one - 0.3 );
	tl.show( '#w0', one, { y: - 50 } );
	tl.show( '#w1', one + 0.6, { y: - 50 } );
	tl.show( '#new-note', one + 0.4 );

	tl.show( '#zoom, #ruler', d.cue( "the node's index", - 0.3 ) );
	tl.show( '#bits-f0', d.cue( "the node's index", - 0.3 ), { y: 16 } );
	tl.show( '#bits-f1, #bits-f2, #bits-f3', d.cue( 'plus the slot numbers' ), { y: 16 } );
	tl.show( '#in-word', d.cue( 'plus the slot numbers', 0.3 ), { scale: 0.5 } );
	tl.show( '#bits-f4, #count', d.cue( 'already in order' ), { y: 16 } );

	tl.show( '#in', d.cue( 'We go straight' ) );
	tl.show( '#nearest', d.cue( 'We go straight', 0.2 ), { scale: 0.3 } );

	// the next child leaves the word, and the one after it moves down to bits 3 and 2

	const take = d.cue( 'we take the next one' );

	tl.hide( '#nearest', d.cue( 'When we come back' ) );
	tl.to( '#s0', { y: EY - CY, duration: 0.8, ease: 'power2.inOut' }, take );
	tl.to( '#s1', { x: fieldMid( 3 ) - fieldMid( 2 ), duration: 0.6, ease: 'power2.inOut' }, take + 0.5 );
	tl.hide( '#count', take + 0.5, { duration: 0.2 } );
	tl.show( '#count-taken', take + 0.7, { duration: 0.2 } );
	tl.show( '#w1-taken', take + 0.5 );

	// 3. the result, and the pointer to the graveyard

	const sum = d.cue( 'Together' );

	tl.hide( '#head, #old, #old-entries, #old-note, #new, #new-note, #w0, #w1, #w1-taken, #zoom, #ruler, #bits, #in-word, #count-taken, #in', sum - 0.3 );
	tl.show( '#fast', d.cue( 'ray queries 20 percent', - 0.2 ), { scale: 0.6 } );
	tl.show( '#small', d.cue( 'a node buffer', - 0.2 ), { scale: 0.6 } );

	tl.to( '#results', { x: - 250, duration: 0.8, ease: 'power2.inOut' }, d.cue( 'Hold onto the sorting' ) );
	tl.show( '#tomb', d.cue( 'I tried distance ordering' ), { y: 40 } );
	tl.show( '#yard', d.cue( 'in the graveyard' ), { y: 12 } );

}
