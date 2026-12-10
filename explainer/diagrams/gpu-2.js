// Memory: the reads down a tree depend on each other, so a thread mostly waits. Memory comes a cache line
// at a time, so a record inside one line is one fetch and one across two lines is two. Then the three rules.

import { build, depthOf, isLeaf, layoutTree, makeScene, nodesOf } from '../shared/bvh2d.js';
import { C, SAFE, arrow, group, line, panel, rect, text } from '../shared/draw.js';
import { key, lanes, thread } from './_gpu.js';

export default function ( d ) {

	const { tl } = d;

	d.add( text( SAFE.x, 230, 'Each read waits for the last', { id: 'head-chain', size: 52, weight: 900 } ) );
	d.add( text( SAFE.x, 230, 'Memory comes a cache line at a time', { id: 'head-cache', size: 52, weight: 900 } ) );
	d.add( text( SAFE.x, 230, 'Three rules', { id: 'head-rules', size: 52, weight: 900 } ) );

	// ---- a tree, and the nodes a thread reads on its way down: the longest way to a leaf

	const root = build( makeScene( { count: 9, seed: 3 } ), { targetLeafSize: 2 } );
	const kids = ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ];
	const at = layoutTree( root, kids, { x: SAFE.x + 20, y: 340, w: 500, levelH: 84 } );
	const chain = [ root ];

	while ( ! isLeaf( chain.at( - 1 ) ) ) chain.push( kids( chain.at( - 1 ) ).reduce( ( a, b ) => depthOf( b ) > depthOf( a ) ? b : a ) );

	const READS = chain.length, box = ( node, opts ) => rect( at.get( node ).x - 26, at.get( node ).y - 16, 52, 32, { rx: 6, ...opts } );

	// ---- the thread over time, and memory below it: a read goes down, and the node comes back up

	const TX = 700, TY = 310, TH = 64, WORK = 40, WAIT = ( SAFE.right - TX - WORK * ( READS + 1 ) ) / READS, MY = 600, MH = 70;
	const time = thread( TX, TY, TH, READS, WORK, WAIT, { id: 'time', label: 'wait' } );
	const cellX = ( i ) => time.waitX( i ) + WAIT / 2;

	d.add( group( 'chain', [
		group( 'tree', [
			nodesOf( root ).filter( ( node ) => node.parent ).map( ( node ) => line( at.get( node.parent ).x, at.get( node.parent ).y, at.get( node ).x, at.get( node ).y, { stroke: C.edge, sw: 3 } ) ),
			nodesOf( root ).map( ( node ) => box( node, { fill: C.panel, stroke: C.dim, sw: 2.5 } ) ),
		] ),
		chain.map( ( node, i ) => box( node, { id: `node${ i }`, fill: C.sun, stroke: C.ink, sw: 2.5 } ) ),

		text( TX, TY - 18, 'one thread, over time', { id: 'time-label', size: 26, fill: C.dim } ),
		group( 'keys', [ key( SAFE.right - 250, TY - 18, C.good, 'work' ), key( SAFE.right - 120, TY - 18, C.warn, 'wait', { idle: true } ) ] ),
		time.svg,

		group( 'memory', [
			rect( TX, MY, SAFE.right - TX, MH, { fill: C.panel, stroke: C.edge, sw: 2, rx: 8 } ),
			Array.from( { length: 23 }, ( _, i ) => line( TX + ( i + 1 ) * ( SAFE.right - TX ) / 24, MY + 12, TX + ( i + 1 ) * ( SAFE.right - TX ) / 24, MY + MH - 12, { stroke: C.edge, sw: 2 } ) ),
			text( TX, MY + MH + 40, 'memory', { size: 26, fill: C.dim } ),
		] ),

		chain.map( ( _, i ) => group( `read${ i }`, [
			arrow( time.waitX( i ) + 4, TY + TH + 10, cellX( i ) - 14, MY - 8, { stroke: C.bounce, sw: 4 } ),
			rect( cellX( i ) - 23, MY + 8, 46, MH - 16, { fill: C.sun, rx: 5 } ),
		] ) ),
		chain.map( ( _, i ) => arrow( cellX( i ) + 14, MY - 8, time.workX( i + 1 ) + WORK / 2, TY + TH + 10, { id: `back${ i }`, stroke: C.sun, sw: 4 } ) ),

		group( 'labels', [
			text( time.waitX( 0 ) + WAIT * 0.22 - 16, 500, 'read', { size: 26, weight: 700, anchor: 'end', fill: C.bounce } ),
			text( time.waitX( 0 ) + WAIT * 0.8 + 14, 500, 'node', { size: 26, weight: 700, fill: C.sun } ),
		] ),

		text( TX, 772, [[ 'Dependent read', C.sun ], ': the next address is in this node' ], { id: 'depends', size: 30, weight: 700 } ),
		text( SAFE.right, 840, 'mostly waiting', { id: 'mostly', size: 44, weight: 900, anchor: 'end', fill: C.warn } ),
	] ) );

	// ---- memory as cache lines: the same record inside one line, and across two

	const LINES = 6, LW = SAFE.w / LINES, RW = LW * 0.6, CH = 100;

	const cache = ( id, y, words, verdict, fill, start, fetched ) => group( id, [
		text( SAFE.x, y - 22, words, { size: 34, weight: 700 } ),
		Array.from( { length: LINES }, ( _, i ) => rect( SAFE.x + i * LW + 3, y, LW - 6, CH, { fill: C.panel, stroke: C.edge, sw: 2.5, rx: 8 } ) ),
		group( `${ id }-fetch`, [
			fetched.map( ( i ) => rect( SAFE.x + i * LW + 3, y, LW - 6, CH, { stroke: fill, sw: 5, rx: 8 } ) ),
			text( SAFE.right, y - 22, verdict, { size: 44, weight: 900, anchor: 'end', fill } ),
		] ),
		group( `${ id }-record`, [
			rect( SAFE.x + start * LW, y + 22, RW, CH - 44, { fill, 'fill-opacity': 0.3, stroke: fill, sw: 3, rx: 6 } ),
			text( SAFE.x + start * LW + RW / 2, y + CH / 2 + 9, 'record', { size: 26, weight: 700, anchor: 'middle' } ),
		] ),
	] );

	d.add( group( 'cache', [
		cache( 'fits', 360, 'Inside one line', 'one fetch', C.good, 2.2, [ 2 ] ),
		text( SAFE.x + LW / 2, 360 + CH / 2 + 9, 'cache line', { id: 'line-name', size: 28, weight: 700, anchor: 'middle', fill: C.dim } ),
		cache( 'across', 620, 'Across two lines', 'two fetches', C.warn, 2.7, [ 2, 3 ] ),
	] ) );

	// ---- the three rules, each with its picture

	const GAP = 36, CW = ( SAFE.w - 2 * GAP ) / 3, CY = 290, IW = CW - 80;
	const few = [ thread( 0, 0, 44, 4, 16, ( IW - 80 ) / 4, { id: 'many' } ), thread( 0, 0, 44, 2, 16, ( IW - 80 ) / 4, { id: 'few' } ) ];

	const RULES = [
		[[ 'Same work in', 'every thread' ], ( x, y ) => lanes( x, y, IW, 210, 12, 5, { id: 'icon-lanes' } ) ],
		[[ 'Few dependent', 'reads' ], ( x, y ) => [
			group( undefined, few[ 0 ].svg, { transform: `translate(${ x } ${ y + 30 })`, opacity: 0.45 } ),
			group( undefined, few[ 1 ].svg, { transform: `translate(${ x } ${ y + 136 })` } ),
		] ],
		[[ 'One cache line', 'per read' ], ( x, y ) => [
			[ 0, 1, 2 ].map( ( i ) => rect( x + i * IW / 3 + 3, y + 50, IW / 3 - 6, 110, { fill: C.ground, stroke: i === 1 ? C.good : C.edge, sw: i === 1 ? 5 : 2.5, rx: 8 } ) ),
			rect( x + IW / 3 + 22, y + 76, IW / 3 - 44, 58, { fill: C.good, 'fill-opacity': 0.3, stroke: C.good, sw: 3, rx: 6 } ),
		] ],
	];

	RULES.forEach( ( [ words, picture ], i ) => {

		const x = SAFE.x + i * ( CW + GAP );

		d.add( group( `rule${ i }`, [
			panel( x, CY, CW, 540, { accent: C.sun } ),
			text( x + 40, CY + 84, String( i + 1 ), { size: 64, weight: 900, fill: C.sun, mono: true } ),
			picture( x + 40, CY + 120 ),
			words.map( ( part, j ) => text( x + 40, CY + 418 + j * 58, part, { size: 46, weight: 900 } ) ),
		] ) );

	} );

	// ---- when

	const step = d.cue( 'Stepping', - 0.2 ), first = d.cue( 'is a read' ), last = d.cue( 'until that node', - 0.4 );

	tl.show( '#head-chain', 0.2, { x: - 24 } );
	tl.show( '#tree', step );
	tl.show( '#time-label, #keys, #memory', step + 0.2 );
	tl.show( '#time-work0', step + 0.4, { scale: 0.5 } );

	chain.forEach( ( _, i ) => {

		const t = first + ( last - first ) * i / ( READS - 1 );

		tl.show( `#read${ i }`, t, { duration: 0.3 } );
		tl.show( `#time-wait${ i }`, t + 0.1, { duration: 0.3 } );
		tl.show( `#back${ i }`, t + 0.45, { duration: 0.3 } );
		tl.show( `#node${ i }`, t + 0.6, { duration: 0.25, scale: 0.5 } );
		tl.show( `#time-work${ i + 1 }`, t + 0.7, { duration: 0.25, scale: 0.5 } );

	} );

	tl.show( '#labels', first + 0.5 );
	tl.show( '#depends', d.cue( 'depends on the read' ), { x: - 16 } );
	tl.show( '#mostly', d.cue( 'until that node' ), { scale: 0.6 } );
	tl.pulse( '#time .wait', d.cue( 'until that node', 0.2 ), { amount: 1.08 } );

	const lines = d.cue( 'And memory arrives', - 0.2 );

	tl.hide( '#chain, #head-chain', lines - 0.2 );
	tl.show( '#head-cache', lines + 0.1, { x: - 24 } );
	tl.show( '#cache', lines + 0.1 );
	tl.show( '#line-name', d.cue( 'a cache line at a time' ) );
	tl.show( '#fits-record', d.cue( 'so a record that fits', - 0.1 ), { scale: 0.6 } );
	tl.show( '#fits-fetch', d.cue( 'costs one fetch' ), { duration: 0.3 } );
	tl.show( '#across', d.cue( 'costs one fetch', 0.7 ), { y: 16 } );

	const rules = d.cue( 'Keep every thread', - 0.4 );

	tl.hide( '#cache, #head-cache', rules - 0.2 );
	tl.show( '#head-rules', rules + 0.1, { x: - 24 } );
	tl.show( '#rule0', d.cue( 'Keep every thread' ), { y: 20 } );
	tl.show( '#rule1', d.cue( 'Make as few' ), { y: 20 } );
	tl.show( '#rule2', d.cue( 'And fit each read' ), { y: 20 } );

	[ 0, 1, 2 ].forEach( ( i ) => tl.pulse( `#rule${ i }`, d.cue( 'one of those three rules', - 0.3 ) + i * 0.15, { amount: 1.04 } ) );

}
