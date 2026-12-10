// The node before: 64 bytes for the boxes of two children, and one such record for every node of the tree.

import { build, isLeaf, layoutTree, makeScene, nodesOf } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, rect, strip, text } from '../shared/draw.js';

export default function ( d ) {

	const { tl } = d;

	d.add( text( SAFE.x, 230, 'One node, 64 bytes', { id: 'head', size: 52, weight: 900 } ) );

	// the record, to scale: 16 words of 4 bytes

	const node = strip( SAFE.x, 300, SAFE.w, [
		{ n: 6, label: 'left child box', sub: 'min x y z · max x y z   (6 floats)', color: C.sun },
		{ n: 6, label: 'right child box', sub: 'min x y z · max x y z   (6 floats)', color: C.bounce },
		{ n: 1, label: [ 'right', 'child' ], sub: 'offset', color: C.violet },
		{ n: 1, label: [ 'split', 'axis' ], sub: 'or count', color: C.good },
		{ n: 2, label: 'unused', sub: 'padding', color: C.faint },
	], { id: 'node', h: 120 } );

	d.add( node.svg );

	// its bytes, counted along the top

	d.add( group( 'ruler', [ 0, 16, 32, 48, 64 ].map( ( bytes ) => [
		line( SAFE.x + SAFE.w * bytes / 64, 276, SAFE.x + SAFE.w * bytes / 64, 292, { stroke: C.faint, sw: 2 } ),
		text( SAFE.x + SAFE.w * bytes / 64, 268, bytes, { size: 22, fill: C.dim, anchor: bytes === 0 ? 'start' : bytes === 64 ? 'end' : 'middle', mono: true } ),
	] ) ) );

	// a tree in which every node is one of these records, leaves too

	const root = build( makeScene( { count: 16 } ), { targetLeafSize: 2 } );
	const places = layoutTree( root, ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ], { x: 560, y: 560, w: 1260, levelH: 62 } );
	const nodes = nodesOf( root );

	d.add( group( 'edges', nodes.filter( ( node ) => node.parent ).map( ( node ) => line( places.get( node.parent ).x, places.get( node.parent ).y, places.get( node ).x, places.get( node ).y, { stroke: C.edge, sw: 3 } ) ) ) );
	d.add( group( 'inner', nodes.filter( ( node ) => ! isLeaf( node ) ).map( ( node ) => rect( places.get( node ).x - 22, places.get( node ).y - 12, 44, 24, { cls: 'rec', fill: C.panel, stroke: C.ink, sw: 2.5, rx: 5 } ) ) ) );
	d.add( group( 'leafs', nodes.filter( isLeaf ).map( ( node ) => rect( places.get( node ).x - 22, places.get( node ).y - 12, 44, 24, { cls: 'rec', fill: C.panel, stroke: C.warn, sw: 2.5, rx: 5 } ) ) ) );

	d.add( group( 'tree-note', [
		text( SAFE.x, 600, 'Binary tree', { size: 40, weight: 700 } ),
		text( SAFE.x, 648, 'two children per node', { size: 28, fill: C.dim } ),
	] ) );

	d.add( group( 'leaf-note', [
		circle( SAFE.x + 12, 742, 10, { fill: 'none', stroke: C.warn, sw: 3 } ),
		text( SAFE.x + 36, 752, 'A leaf is a full record too', { size: 30, weight: 700, fill: C.warn } ),
		text( SAFE.x + 36, 792, 'its two boxes go unused', { size: 26, fill: C.dim } ),
	] ) );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#ruler', d.cue( '64 bytes', - 0.2 ) );
	tl.show( '#node-f4', d.cue( '64 bytes' ) );
	tl.show( '#node-f0, #node-f1', d.cue( 'boxes of its two children' ), { stagger: 0.35, y: 16 } );
	tl.show( '#node-f2, #node-f3', d.cue( 'both child tests' ), { stagger: 0.2, y: 16 } );
	tl.pulse( '#node-f0, #node-f1', d.cue( 'the moment you load' ), { amount: 1.03 } );

	tl.show( '#tree-note', d.cue( 'Every node of the tree', - 0.5 ), { x: - 24 } );
	tl.show( '#edges', d.cue( 'Every node of the tree', - 0.3 ) );
	tl.show( '#inner .rec', d.cue( 'Every node of the tree' ), { stagger: 0.03, scale: 0.4 } );
	tl.show( '#leafs .rec', d.cue( 'leaves included' ), { stagger: 0.03, scale: 0.4 } );
	tl.show( '#leaf-note', d.cue( 'leaves included', 0.3 ), { x: - 24 } );

}
