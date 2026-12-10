// The edge case of the clamp, a ray that runs along the side of a child, and then hoisting: the reciprocal
// of the direction was computed at every box test, and is now computed once and carried in the traversal ray.

import { build, collapse, layoutTree, makeScene, nodesOf, random, ray, traceWide, view, wideChildren } from '../shared/bvh2d.js';
import { C, SAFE, arrow, circle, group, line, path, rect, strip } from '../shared/draw.js';
import { text } from './_leaves.js';

// A number that a timeline sets, in a color.
const counter = ( x, y, id, fill ) => `<text x="${ x }" y="${ y }" class="mono" font-size="76" font-weight="900"><tspan id="${ id }" fill="${ fill }">0</tspan></text>`;

export default function ( d ) {

	const { tl } = d;

	// ---- the edge case: the four children of a real root, and a ray along the bottom side of one of them

	const scene = makeScene( { count: 14 } ), root = collapse( build( scene, { targetLeafSize: 4 } ) );
	const v = view( SAFE.x, 190, 1100, 620 ), child = root.children[ 1 ];
	const edgeY = child.min[ 1 ], from = v.point( [ 0.5, edgeY ] ), to = v.point( [ 12.4, edgeY ] );
	const corner = v.point( child.min ), far = v.point( [ child.max[ 0 ], child.min[ 1 ] ] );

	d.add( group( 'edge', [
		group( 'edge-scene', [
			scene.map( ( item ) => v.triangle( item ) ),
			root.children.map( ( box, slot ) => box === child ? '' : v.box( box, { stroke: C.kids[ slot ], sw: 3, fill: C.kids[ slot ], 'fill-opacity': 0.06 } ) ),
			v.box( child, { id: 'edge-child', stroke: C.kids[ 1 ], sw: 3, fill: C.kids[ 1 ], 'fill-opacity': 0.06 } ),
		] ),
		v.box( child, { id: 'edge-missed', stroke: C.warn, sw: 5, dash: '14 10', fill: C.warn, 'fill-opacity': 0.1 } ),
		group( 'edge-ray', [
			arrow( from[ 0 ], from[ 1 ], to[ 0 ], to[ 1 ], { stroke: C.bounce, sw: 5 } ),
			circle( from[ 0 ], from[ 1 ], 9, { fill: C.bounce } ),
		] ),
		line( corner[ 0 ], corner[ 1 ], far[ 0 ], far[ 1 ], { id: 'edge-side', stroke: C.warn, sw: 9, opacity: 0.9 } ),
		text( ( corner[ 0 ] + far[ 0 ] ) / 2, v.point( child.max )[ 1 ] - 18, 'can be missed', { id: 'edge-label', size: 34, weight: 900, fill: C.warn, anchor: 'middle' } ),
		text( from[ 0 ], from[ 1 ] + 44, 'exactly along the side', { id: 'edge-along', size: 28, fill: C.bounce } ),

		group( 'edge-math', [
			text( 1270, 300, '( side − origin.y ) × 10¹⁸', { size: 34, mono: true, weight: 700 } ),
			path( 'M 1280 322 L 1280 336 L 1596 336 L 1596 322', { stroke: C.warn, sw: 3 } ),
			text( 1438, 378, '≈ 0', { size: 34, mono: true, weight: 900, fill: C.warn, anchor: 'middle' } ),
			text( 1270, 446, 'not enormous: either sign', { size: 30, fill: C.dim } ),
		] ),
		group( 'edge-doc', [
			circle( 1286, 560, 16, { fill: 'none', stroke: C.good, sw: 3 } ),
			path( 'M 1278 560 L 1284 567 L 1295 553', { stroke: C.good, sw: 3.5 } ),
			text( 1320, 571, 'documented in the code', { size: 30, weight: 700 } ),
		] ),
		group( 'edge-test', [
			circle( 1286, 632, 16, { fill: 'none', stroke: C.good, sw: 3 } ),
			path( 'M 1278 632 L 1284 639 L 1295 625', { stroke: C.good, sw: 3.5 } ),
			text( 1320, 643, 'tested against brute force', { size: 30, weight: 700 } ),
		] ),
	] ) );

	tl.show( '#edge-scene', 0.3 );
	tl.show( '#edge-ray', d.cue( 'A parallel ray' ), { x: - 40 } );
	tl.show( '#edge-along, #edge-side', d.cue( 'almost exactly' ) );
	tl.show( '#edge-math', d.cue( 'almost exactly', 0.5 ), { y: 14 } );
	tl.show( '#edge-missed, #edge-label', d.cue( 'can miss that child' ) );
	tl.show( '#edge-doc', d.cue( 'documented' ), { x: 24 } );
	tl.show( '#edge-test', d.cue( 'the tests compare' ), { x: 24 } );
	tl.hide( '#edge', d.cue( 'The second part', - 0.2 ) );

	// ---- hoisting: the same ray through the same tree, before and after

	const wide = collapse( build( makeScene( { count: 50 } ), { targetLeafSize: 2 } ) );
	const rand = random( 2 );
	let trace = null;

	for ( let i = 0; i < 500; i ++ ) {

		const origin = [ rand() * 16, rand() * 9 ], angle = rand() * Math.PI * 2;
		const result = traceWide( wide, ray( origin, [ Math.cos( angle ), Math.sin( angle ) ] ) );

		if ( trace === null || result.nodes > trace.nodes ) trace = result;

	}

	const visits = trace.steps.filter( ( step ) => step.kind === 'node' ).map( ( step ) => step.wide );
	const NW = 78, NH = 34, SLOT = 16.5;

	const tree = ( id, x, hoisted ) => {

		const places = layoutTree( wide, wideChildren, { x, y: 330, w: 800, levelH: 104 } ), nodes = nodesOf( wide, wideChildren );
		const slotX = ( node, slot ) => places.get( node ).x - NW / 2 + 6 + slot * ( SLOT + 0.67 ) + SLOT / 2;

		return group( id, [
			nodes.flatMap( ( node ) => node.children.filter( ( child ) => child.node ).map( ( child ) => line( slotX( node, child.slot ), places.get( node ).y + NH / 2, places.get( child.node ).x, places.get( child.node ).y - NH / 2, { stroke: C.edge, sw: 3 } ) ) ),
			nodes.map( ( node ) => group( `${ id }-n${ node.id }`, [
				rect( places.get( node ).x - NW / 2, places.get( node ).y - NH / 2, NW, NH, { cls: 'body', fill: C.panel, stroke: C.faint, sw: 2.5, rx: 6 } ),
				[ 0, 1, 2, 3 ].map( ( slot ) => rect( slotX( node, slot ) - SLOT / 2 + 1, places.get( node ).y - 9, SLOT - 2, 18, { fill: slot < node.children.length ? C.kids[ slot ] : C.edge, 'fill-opacity': slot < node.children.length ? ( node.children[ slot ].node ? 0.9 : 0.4 ) : 1, rx: 3 } ) ),
			] ) ),
			hoisted ? '' : visits.map( ( node, i ) => group( `${ id }-d${ i }`, [
				circle( places.get( node ).x + NW / 2, places.get( node ).y - NH / 2, 15, { fill: C.warn, stroke: C.ground, sw: 3 } ),
				text( places.get( node ).x + NW / 2, places.get( node ).y - NH / 2 + 9, '÷', { size: 26, weight: 900, fill: C.ground, anchor: 'middle' } ),
			], { cls: 'div' } ) ),
			hoisted ? group( `${ id }-once`, [
				circle( places.get( wide ).x, places.get( wide ).y - 62, 17, { fill: C.good } ),
				text( places.get( wide ).x, places.get( wide ).y - 52, '÷', { size: 30, weight: 900, fill: C.ground, anchor: 'middle' } ),
				arrow( places.get( wide ).x, places.get( wide ).y - 42, places.get( wide ).x, places.get( wide ).y - NH / 2 - 3, { stroke: C.good, sw: 3, head: 10 } ),
				text( places.get( wide ).x + 30, places.get( wide ).y - 52, 'before the loop', { size: 24, fill: C.good } ),
			] ) : '',
		] );

	};

	const LX = SAFE.x, RX = 1024;

	d.add( group( 'hoist', [
		group( 'old', [
			text( LX, 214, 'before', { size: 40, weight: 900 } ),
			text( LX + 150, 214, 'at every box test', { size: 30, fill: C.warn } ),
			tree( 'old-tree', LX, false ),
			counter( LX, 740, 'old-count', C.warn ),
			text( LX + 22 + 46 * String( visits.length ).length, 720, '× ( 1 / direction )', { size: 32, mono: true } ),
		] ),
		group( 'new', [
			text( RX, 214, 'after', { size: 40, weight: 900 } ),
			text( RX + 122, 214, 'once per ray, per object', { id: 'new-sub', size: 30, fill: C.good } ),
			tree( 'new-tree', RX, true ),
			counter( RX, 740, 'new-count', C.good ),
			text( RX + 68, 720, '× ( 1 / direction )', { size: 32, mono: true } ),
		] ),
		line( 960, 190, 960, 740, { stroke: C.edge, sw: 2 } ),
	] ) );

	// the record that carries it

	const record = strip( SAFE.x + 430, 782, SAFE.w - 430, [
		{ n: 3, label: 'origin', color: C.dim },
		{ n: 3, label: 'direction', color: C.dim },
		{ n: 1, label: [ 'max', 'Dist' ], color: C.dim },
		{ n: 3, label: 'invDirection', color: C.good },
		{ n: 1, label: [ 'dist', 'Scale' ], color: C.dim },
	], { id: 'rec', h: 96 } );

	d.add( group( 'struct', [
		text( SAFE.x, 826, 'BVHTraversalRay', { size: 38, mono: true, weight: 700 } ),
		text( SAFE.x, 866, 'carried down the tree', { size: 26, fill: C.dim } ),
		record.svg,
	] ) );

	const start = d.cue( 'The second part' );

	tl.show( '#hoist', start + 0.1 );
	tl.show( '#new', d.cue( 'Now it', - 0.2 ) );
	tl.show( '#old-tree .div', d.cue( 'recomputed' ), { duration: 0.01 } );
	tl.set( '#old-tree .div', { opacity: 0 }, d.cue( 'recomputed' ) );

	// the ray walks down the tree: on the left every box test divides, on the right none does

	const walk = ( id, from, until, count ) => {

		visits.forEach( ( node, i ) => {

			const at = from + ( until - from ) * i / visits.length;

			tl.to( `#${ id }-n${ node.id } .body`, { stroke: C.bounce, fill: '#12333b', duration: 0.2 }, at );

			if ( count ) {

				tl.to( `#${ id }-d${ i }`, { opacity: 1, duration: 0.15 }, at + 0.05 );
				tl.set( '#old-count', { textContent: i + 1 }, at + 0.05 );

			}

		} );

	};

	walk( 'old-tree', d.cue( 'recomputed' ), d.cue( 'Now it', - 0.3 ), true );

	tl.show( '#new-tree-once', d.cue( 'computed once' ), { y: - 16 } );
	tl.set( '#new-count', { textContent: 1 }, d.cue( 'computed once' ) );
	tl.pulse( '#new-count', d.cue( 'computed once', 0.05 ), { amount: 1.3 } );
	walk( 'new-tree', d.cue( 'computed once', 0.5 ), d.cue( 'carried in', - 0.1 ), false );

	tl.show( '#struct', d.cue( 'carried in' ), { y: 16 } );
	tl.pulse( '#rec-f3', d.cue( 'traversal-ray struct', 0.4 ), { amount: 1.05 } );

}
