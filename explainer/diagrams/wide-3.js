// A leaf without a node of its own: the leaf nodes below a wide node move up into its child slots,
// each slot then names its triangles, and the tree of a scene keeps only its inner records.

import { build, collapse, isLeaf, makeScene, nodesOf, wideChildren } from '../shared/bvh2d.js';
import { C, SAFE, group, line, polygon, rect } from '../shared/draw.js';
import { text } from './_wide.js';

export default function ( d ) {

	const { tl } = d;

	// a scene whose tree has a wide node of four leaves, one of them triangles 120 to 123

	const scene = makeScene( { count: 136, seed: 28 } );
	const root = build( scene, { targetLeafSize: 4 } ), wides = nodesOf( collapse( root ), wideChildren );
	const leaves = nodesOf( root ).filter( isLeaf ), first = new Map();

	leaves.reduce( ( offset, leaf ) => first.set( leaf, offset ) && offset + leaf.triangles.length, 0 );

	const said = leaves.find( ( leaf ) => first.get( leaf ) === 120 && leaf.triangles.length === 4 );
	const parent = wides.find( ( node ) => node.children.some( ( child ) => child.leaf === said ) );
	const kids = parent.children.map( ( child ) => child.leaf ), from = first.get( kids[ 0 ] ), total = kids.reduce( ( sum, leaf ) => sum + leaf.triangles.length, 0 );

	if ( kids.length !== 4 || kids.some( ( leaf ) => leaf === undefined ) ) throw new Error( 'wide-3: the node drawn is not one of four leaves.' );

	const range = ( leaf ) => `tris ${ first.get( leaf ) }–${ first.get( leaf ) + leaf.triangles.length - 1 }`;

	// ---- left: the node, the leaf nodes below it, and the triangles

	const LW = 1084, SLOT = LW / 4, slotMid = ( j ) => SAFE.x + ( j + 0.5 ) * SLOT;
	const RY = 236, RH = 136, NY = 486, NH = 104, NW = 248, TY = 706, CELL = ( LW - 80 ) / total;
	const cellX = ( index ) => SAFE.x + 40 + ( index - from ) * CELL, rangeMid = ( leaf ) => cellX( first.get( leaf ) ) + leaf.triangles.length * CELL / 2;

	d.add( text( SAFE.x, 208, 'Four child slots', { id: 'title', size: 40, weight: 700 } ) );

	// each slot to its triangles: at first the line passes through a leaf node

	d.add( group( 'links', kids.map( ( leaf, j ) => line( slotMid( j ), RY + RH, rangeMid( leaf ), TY - 6, { stroke: C.kids[ j ], sw: 4 } ) ) ) );

	d.add( group( 'gone', [
		rect( SAFE.x, NY - 10, LW, NH + 20, { stroke: C.good, sw: 3, rx: 14, dash: '14 12', fill: C.ground, 'fill-opacity': 0.55 } ),
		text( ( slotMid( 1 ) + slotMid( 2 ) ) / 2, NY + NH / 2 + 12, 'one dependent read less', { size: 34, weight: 900, fill: C.good, anchor: 'middle' } ),
	] ) );

	d.add( group( 'node', kids.map( ( leaf, j ) => group( undefined, [
		rect( SAFE.x + j * SLOT + 4, RY, SLOT - 8, RH, { fill: C.panel, rx: 12 } ),
		rect( SAFE.x + j * SLOT + 4, RY, SLOT - 8, RH, { fill: C.kids[ j ], 'fill-opacity': 0.14, stroke: C.kids[ j ], sw: 3, rx: 12 } ),
		text( SAFE.x + j * SLOT + 24, RY + 36, `slot ${ j }`, { size: 24, fill: C.kids[ j ], mono: true } ),
		text( slotMid( j ), RY + 92, '→ node', { cls: 'pointer', size: 32, fill: C.dim, anchor: 'middle', mono: true } ),
	], { cls: 'slot' } ) ) ) );

	d.add( kids.map( ( leaf, j ) => group( `leaf${ j }`, [
		rect( slotMid( j ) - NW / 2, NY, NW, NH, { cls: 'shell', fill: C.panel, stroke: C.warn, sw: 3, rx: 10 } ),
		text( slotMid( j ), NY + 36, 'leaf node', { cls: 'shell', size: 24, weight: 700, fill: C.warn, anchor: 'middle' } ),
		text( slotMid( j ), NY + 80, range( leaf ), { id: `says${ j }`, size: 30, weight: 700, anchor: 'middle', mono: true } ),
	] ) ) );

	// the triangles of the four leaves, in the order they are stored, each drawn as it is in the scene

	const glyph = ( item, x, color ) => {

		const size = Math.max( item.max[ 0 ] - item.min[ 0 ], item.max[ 1 ] - item.min[ 1 ] ), fit = Math.min( CELL - 22, 44 ) / size;
		return polygon( item.points.map( ( [ px, py ] ) => [ x + CELL / 2 + ( px - ( item.min[ 0 ] + item.max[ 0 ] ) / 2 ) * fit, TY + 34 - ( py - ( item.min[ 1 ] + item.max[ 1 ] ) / 2 ) * fit ] ), { fill: color, 'fill-opacity': 0.55, stroke: color, sw: 2, 'stroke-linejoin': 'round' } );

	};

	d.add( group( 'tris', [
		text( SAFE.x + LW - 40, TY - 18, 'triangles', { size: 24, fill: C.dim, anchor: 'end' } ),
		text( SAFE.x + 16, TY + 44, '…', { size: 30, fill: C.faint, anchor: 'middle' } ),
		text( SAFE.x + LW - 16, TY + 44, '…', { size: 30, fill: C.faint, anchor: 'middle' } ),
		kids.map( ( leaf, j ) => leaf.triangles.map( ( item, n ) => [
			rect( cellX( first.get( leaf ) + n ) + 3, TY, CELL - 6, 68, { fill: C.panel, stroke: C.kids[ j ], sw: 2.5, rx: 6 } ),
			glyph( item, cellX( first.get( leaf ) + n ), C.kids[ j ] ),
			text( cellX( first.get( leaf ) + n ) + CELL / 2, TY + 102, first.get( leaf ) + n, { cls: leaf === said ? 'said' : undefined, size: 24, fill: C.dim, anchor: 'middle', mono: true } ),
		] ) ),
	] ) );

	d.add( rect( cellX( 120 ) - 3, TY - 6, 4 * CELL + 6, 80, { id: 'said-range', stroke: C.ink, sw: 4, rx: 10 } ) );

	// ---- right: every node record of the tree of this scene, the leaf nodes last

	const RX = 1264, PER = 10, PITCH = ( SAFE.right - RX ) / PER, records = wides.length + leaves.length;
	const square = ( i, opts ) => rect( RX + ( i % PER ) * PITCH + 4, 392 + Math.floor( i / PER ) * PITCH + 4, PITCH - 8, PITCH - 8, { rx: 7, sw: 2.5, fill: C.panel, ...opts } );

	d.add( group( 'records', [
		text( RX + 4, 208, 'Node records', { size: 40, weight: 700 } ),
		text( RX + 4, 348, records, { id: 'count', size: 120, weight: 900, mono: true } ),
		wides.map( ( node, i ) => square( i, { cls: 'inner', stroke: C.ink } ) ),
		leaves.map( ( leaf, i ) => square( wides.length + i, { cls: 'leafy', stroke: C.warn } ) ),
		rect( RX + 250, 322, 26, 26, { cls: 'legend', stroke: C.warn, sw: 2.5, rx: 6 } ),
		text( RX + 290, 345, 'leaf nodes', { cls: 'legend', size: 28, weight: 700, fill: C.warn } ),
	] ) );

	// ---- when

	const up = d.cue( 'A leaf is just', 0.3 ), says = d.cue( 'triangles 120', 0.2 ), removes = d.cue( 'removes a whole level', - 0.2 );

	tl.show( '#title', 0.2, { x: - 24 } );
	tl.show( '#node .slot', 0.2, { stagger: 0.06, y: 16 } );
	tl.show( '#links', 0.5 );
	tl.show( '#tris', 0.5 );
	kids.forEach( ( leaf, j ) => tl.show( `#leaf${ j }`, 0.5 + j * 0.06, { scale: 0.6 } ) );
	tl.show( '#records', 0.7, { x: 24 } );

	kids.forEach( ( leaf, j ) => tl.pulse( `#leaf${ j }`, d.cue( 'a node of their own' ) + j * 0.05, { amount: 1.08 } ) );
	tl.pulse( '.leafy', d.cue( 'a node of their own' ), { amount: 1.25 } );

	// the leaf nodes move up into the slots, and what is left of each is what the slot says

	kids.forEach( ( leaf, j ) => tl.to( `#leaf${ j }`, { y: RY + 92 - ( NY + 80 ), duration: 0.8, ease: 'power2.inOut' }, up + j * 0.08 ) );
	tl.to( '.shell', { opacity: 0, duration: 0.35 }, up + 0.55 );
	tl.hide( '.pointer', up + 0.3 );

	tl.set( '#said-range', { opacity: 0 }, 0 );
	tl.to( '#said-range', { opacity: 1, duration: 0.3 }, says );
	tl.to( '.said', { fill: C.ink, duration: 0.3 }, says );
	tl.pulse( `#says${ kids.indexOf( said ) }`, says, { amount: 1.15 } );

	// a level of the tree has gone, and its records with it

	tl.show( '#gone', removes, { scale: 0.96 } );
	tl.to( '.leafy', { opacity: 0.16, duration: 0.25, stagger: 0.012 }, removes + 0.3 );
	tl.to( '.legend', { opacity: 0.16, duration: 0.4 }, removes + 0.3 );
	tl.count( '#count', removes + 0.3, records, wides.length, { duration: 0.8 } );
	tl.to( '#count', { fill: C.good, duration: 0.3 }, removes + 1.1 );

}
