// Four distances become four sortable integers that carry their slot, and five comparators put them in order.
// The distances are those of a real ray into a real node, and the bits are theirs.

import { build, collapse, hitBox, makeScene, ray } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, rect } from '../shared/draw.js';
import { warp } from './_gpu.js';
import { badge } from './_leaves.js';
import { floatBits, text } from './_node.js';

export default function ( d ) {

	const { tl } = d;

	const root = collapse( build( makeScene( { count: 40, seed: 2 } ), { targetLeafSize: 2 } ) );
	const aim = ray( [ 15.7, 7 ], [ Math.cos( 204 * Math.PI / 180 ), Math.sin( 204 * Math.PI / 180 ) ] );
	const dist = root.children.map( ( child ) => Math.fround( hitBox( aim, child ) ) );

	// the keys, as the shader makes them
	const SKIP = 0xffffffff;
	const keys = dist.map( ( t, slot ) => t >= 0 ? ( ( floatBits( t ) & 0xfffffffc ) | slot ) >>> 0 : SKIP );
	const binary = ( bits ) => ( bits >>> 0 ).toString( 2 ).padStart( 32, '0' );

	if ( dist.filter( ( t ) => t < 0 ).length !== 1 ) throw new Error( 'sort-2: one child is to be missed.' );

	d.add( text( SAFE.x, 230, 'Sorting without branches', { id: 'head', size: 52, weight: 900 } ) );

	const WIRE = [ 380, 500, 620, 740 ], HEAD = 306;
	const BITS = 348, CHAR = 28 * 0.6, LOW = BITS + 30 * CHAR;

	// 1. each child: its slot, its distance, the bits of the distance, and the key they become

	d.add( group( 'slots', dist.map( ( t, slot ) => group( null, [
		circle( SAFE.x + 28, WIRE[ slot ], 28, { fill: C.kids[ slot ] } ),
		text( SAFE.x + 28, WIRE[ slot ] + 13, slot, { size: 36, weight: 900, mono: true, anchor: 'middle', fill: C.ground } ),
	] ) ) ) );

	d.add( group( 'dist', [
		text( SAFE.x + 84, HEAD, 'distance', { size: 28, fill: C.dim } ),
		dist.map( ( t, slot ) => text( SAFE.x + 84, WIRE[ slot ] + 15, t >= 0 ? t.toFixed( 2 ) : 'miss', { cls: 'value', size: 44, weight: 700, mono: true, fill: t >= 0 ? C.ink : C.warn } ) ),
	] ) );

	d.add( group( 'bits', [
		text( BITS, HEAD, 'the same 32 bits', { size: 28, fill: C.dim } ),
		dist.map( ( t, slot ) => {

			const bits = binary( floatBits( t ) );

			return group( null, [
				text( BITS, WIRE[ slot ] + 10, [[ bits.slice( 0, 9 ), C.dim ], [ bits.slice( 9, 30 ), C.ink ]], { cls: t >= 0 ? 'high' : 'high gone', size: 28, mono: true } ),
				text( LOW, WIRE[ slot ] + 10, bits.slice( 30 ), { cls: 'low gone', size: 28, mono: true } ),
			], { cls: 'row' } );

		} ),
	] ) );

	d.add( text( BITS + 286, HEAD, 'as an integer', { id: 'integer', size: 28, weight: 700, fill: C.sun } ) );

	d.add( group( 'keys', [
		text( LOW + CHAR, HEAD, 'slot', { id: 'slot-name', size: 28, weight: 700, anchor: 'middle' } ),
		dist.map( ( t, slot ) => t >= 0 ? group( null, [
			rect( LOW - 5, WIRE[ slot ] - 22, 2 * CHAR + 10, 44, { fill: C.kids[ slot ], 'fill-opacity': 0.25, stroke: C.kids[ slot ], sw: 2.5, rx: 6 } ),
			text( LOW, WIRE[ slot ] + 10, binary( keys[ slot ] ).slice( 30 ), { size: 28, weight: 900, mono: true, fill: C.kids[ slot ] } ),
		], { cls: 'key' } ) : group( null, [
			text( BITS, WIRE[ slot ] + 10, binary( SKIP ), { size: 28, weight: 700, mono: true, fill: C.warn } ),
			text( BITS, WIRE[ slot ] + 46, 'a miss sorts last', { size: 24, fill: C.warn } ),
		], { cls: 'key' } ) ),
	] ) );

	// 2. the network: four wires, and five comparators that each put the smaller key on the upper wire

	const X0 = 916, START = X0 + 96, END = SAFE.right - 90, TOKEN = 176;
	const STAGES = [
		[ { pair: [ 0, 1 ], x: 1196 }, { pair: [ 2, 3 ], x: 1196 } ],
		[ { pair: [ 0, 2 ], x: 1372 }, { pair: [ 1, 3 ], x: 1428 } ],
		[ { pair: [ 1, 2 ], x: 1604 } ],
	];

	d.add( group( 'network', [
		text( X0 + 84, HEAD, 'sorting network', { size: 28, fill: C.dim } ),
		WIRE.map( ( y ) => line( X0, y, SAFE.right, y, { cls: 'wire', stroke: C.faint, sw: 3 } ) ),
		STAGES.flat().map( ( { pair: [ a, b ], x } ) => group( null, [
			line( x, WIRE[ a ], x, WIRE[ b ], { stroke: C.ink, sw: 4 } ),
			circle( x, WIRE[ a ], 10 ),
			circle( x, WIRE[ b ], 10 ),
		], { cls: 'compare' } ) ),
	] ) );

	d.add( group( 'tokens', dist.map( ( t, slot ) => group( `token${ slot }`, [
		rect( START - TOKEN / 2, WIRE[ slot ] - 32, TOKEN, 64, { fill: '#1b2026', stroke: C.kids[ slot ], sw: 3.5, rx: 10 } ),
		rect( START - TOKEN / 2, WIRE[ slot ] - 32, TOKEN, 64, { fill: C.kids[ slot ], 'fill-opacity': 0.2, rx: 10 } ),
		text( START - 74, WIRE[ slot ] + 10, t >= 0 ? t.toFixed( 2 ) : 'miss', { size: 28, weight: 700, mono: true, fill: t >= 0 ? C.ink : C.warn } ),
		group( null, [
			circle( START + 58, WIRE[ slot ], 19, { fill: C.kids[ slot ] } ),
			text( START + 58, WIRE[ slot ] + 10, slot, { size: 28, weight: 900, mono: true, anchor: 'middle', fill: C.ground } ),
		], { cls: 'index' } ),
	], { cls: 'token' } ) ) ) );

	d.add( group( 'free', [
		text( X0, 846, 'no branches', { cls: 'f0', size: 34, weight: 700, fill: C.good } ),
		text( X0 + 234, 846, 'no loops', { cls: 'f1', size: 34, weight: 700, fill: C.good } ),
	] ) );
	// what a network costs at each width, and the warp that runs this one: the same comparisons in every thread
	d.add( group( 'widths', [
		text( SAFE.x, 822, 'comparisons to sort', { size: 26, fill: C.dim } ),
		badge( SAFE.x, 834, '19', 'for 8 children', { id: 'cmp8', fill: C.warn, size: 36, h: 54 } ),
		badge( SAFE.x + 350, 834, '5', 'for 4 children', { id: 'cmp4', size: 36, h: 54 } ),
	] ) );
	d.add( warp( 1470, 798, 344, 80, { id: 'warp', side: true, count: 12, steps: 5, gap: 4 } ) );

	d.add( text( END, WIRE[ 0 ] - 48, 'nearest', { id: 'nearest', size: 26, weight: 700, anchor: 'middle', fill: C.good } ) );

	// the timeline

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#slots, #dist', d.cue( 'Sorting four floats' ), { y: 16 } );
	tl.show( '#bits', d.cue( 'bit pattern', - 0.4 ) );
	tl.show( '#bits .row', d.cue( 'bit pattern', - 0.4 ), { stagger: 0.12, x: - 16 } );
	tl.show( '#integer', d.cue( 'as an integer', - 0.6 ), { y: 10 } );

	const write = d.cue( 'overwrite the bottom two bits' );

	tl.hide( '#bits .gone', write, { duration: 0.2 } );
	tl.show( '#slot-name', write );
	tl.show( '#keys .key', write + 0.15, { stagger: 0.12, scale: 1.6 } );

	// the keys go along the wires, and change wires where a comparator finds them out of order

	const run = d.cue( 'run a five-comparison' ), arrive = d.cue( 'Out come the children', 0.5 ), unit = ( arrive - run - 0.5 ) / ( STAGES.length + 0.5 );
	const on = [ 0, 1, 2, 3 ]; // the token on each wire

	tl.show( '#network', run - 0.3 );
	tl.show( '#tokens .token', run, { stagger: 0.06, x: - 60 } );

	STAGES.forEach( ( stage, i ) => {

		const at = run + 0.5 + i * unit, sides = new Map();

		for ( const { pair, x } of stage ) pair.forEach( ( wire ) => sides.set( wire, x ) );

		on.forEach( ( token, wire ) => tl.to( `#token${ token }`, { x: ( sides.get( wire ) ?? stage[ 0 ].x ) - START, duration: unit * 0.55, ease: 'power1.inOut' }, at ) );

		for ( const { pair: [ a, b ] } of stage ) {

			if ( keys[ on[ a ] ] <= keys[ on[ b ] ] ) continue;

			tl.to( `#token${ on[ a ] }`, { y: WIRE[ b ] - WIRE[ on[ a ] ], duration: unit * 0.4, ease: 'power2.inOut' }, at + unit * 0.55 );
			tl.to( `#token${ on[ b ] }`, { y: WIRE[ a ] - WIRE[ on[ b ] ], duration: unit * 0.4, ease: 'power2.inOut' }, at + unit * 0.55 );
			[ on[ a ], on[ b ] ] = [ on[ b ], on[ a ] ];

		}

	} );

	tl.to( '#tokens .token', { x: END - START, duration: unit * 0.5, ease: 'power1.inOut' }, run + 0.5 + STAGES.length * unit );

	if ( on.some( ( token, wire ) => wire > 0 && keys[ on[ wire - 1 ] ] > keys[ token ] ) ) throw new Error( 'sort-2: the network did not sort.' );

	tl.show( '#widths', d.cue( 'With eight children', - 0.2 ) );
	tl.show( '#cmp8', d.cue( 'nineteen comparisons', - 0.2 ), { x: - 16 } );
	tl.show( '#cmp4', d.cue( 'With four', 0.1 ), { x: - 16 } );
	tl.show( '#warp', d.cue( 'every thread in the warp', - 0.1 ), { x: 16 } );
	tl.show( '#warp-grid .step', d.cue( 'the same five comparisons', - 0.2 ), { stagger: 0.18, duration: 0.2 } );
	tl.pulse( '#network .compare', d.cue( 'the same five comparisons' ), { amount: 1.2 } );

	tl.show( '#free .f0', d.cue( 'No branches' ), { y: 12 } );
	tl.show( '#free .f1', d.cue( 'no loops' ), { y: 12 } );
	tl.show( '#nearest', d.cue( 'in order' ), { y: 10 } );
	tl.pulse( '#tokens .index', d.cue( 'carrying its index' ), { amount: 1.4 } );
	tl.pulse( '#keys .key', d.cue( 'two bits of the mantissa' ), { amount: 1.25 } );

}
