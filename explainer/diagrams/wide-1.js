// Four children per node: the binary tree of a scene collapses into its four-wide tree, half as deep,
// the same ray takes half the steps through it, and one step tests the four boxes of a node as one vec4.

import { build, collapse, depthOf, isLeaf, layoutTree, makeScene, nodesOf, pointAt, ray, traceBinary, traceWide, view, wideChildren } from '../shared/bvh2d.js';
import { C, SAFE, arrow, circle, group, line, panel, rect } from '../shared/draw.js';
import { record, slotX, text, wideKids } from './_wide.js';

export default function ( d ) {

	const { tl } = d;

	// one scene, its binary tree, the four-wide tree it collapses into, and one ray through both

	const scene = makeScene( { count: 44, seed: 33 } );
	const root = build( scene, { targetLeafSize: 2 } ), wide = collapse( root );
	const nodes = nodesOf( root ), wides = nodesOf( wide, wideChildren );
	const angle = - 7.5 * Math.PI / 180, aRay = ray( [ - 0.4, 4 ], [ Math.cos( angle ), Math.sin( angle ) ] );
	const before = traceBinary( root, aRay ), after = traceWide( wide, aRay );
	const binarySteps = before.steps.filter( ( step ) => step.kind === 'node' ).length;

	const LEVEL = 66, TOP = 284, LX = 124, LW = 736, RX = 1010, RW = SAFE.right - RX, SHIFT = RX + ( RW - LW ) / 2 - LX;
	const binaryKids = ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ];
	const at2 = layoutTree( root, binaryKids, { x: LX, y: TOP, w: LW, levelH: LEVEL } );
	const at4 = layoutTree( wide, wideKids, { x: RX, y: TOP, w: RW, levelH: LEVEL } );

	const small = ( x, y, node, opts ) => rect( x - 13, y - 10, 26, 20, { fill: C.panel, stroke: isLeaf( node ) ? C.warn : C.ink, sw: 2.5, rx: 4, ...opts } );
	const edges = ( shift ) => nodes.filter( ( node ) => node.parent ).map( ( node ) => line( at2.get( node.parent ).x + shift, at2.get( node.parent ).y, at2.get( node ).x + shift, at2.get( node ).y, { stroke: C.edge, sw: 3 } ) );

	// a title with two counts at its right, and the levels of a tree as ticks down its side

	const title = ( id, x, right, words, levels, steps, color ) => group( id, [
		text( x, 216, words, { size: 44, weight: 900 } ),
		text( right, 216, [[ String( steps ), color ], ' steps' ], { id: `${ id }-steps`, size: 32, weight: 700, anchor: 'end', fill: C.dim, mono: true } ),
		text( right - 230, 216, [[ String( levels ), C.ink ], ' levels' ], { id: `${ id }-levels`, size: 32, weight: 700, anchor: 'end', fill: C.dim, mono: true } ),
	] );

	const ruler = ( id, x, levels ) => group( id, [
		line( x, TOP, x, TOP + ( levels - 1 ) * LEVEL, { stroke: C.faint, sw: 3 } ),
		Array.from( { length: levels }, ( _, i ) => line( x - 8, TOP + i * LEVEL, x + 8, TOP + i * LEVEL, { stroke: C.dim, sw: 3 } ) ),
	] );

	// ---- left: the binary tree, and the records the ray read in it

	d.add( group( 'left', [
		title( 'two', SAFE.x, LX + LW + 20, 'Two children', depthOf( root ), binarySteps, C.sun ),
		ruler( 'two-ruler', SAFE.x + 4, depthOf( root ) ),
		group( 'two-edges', edges( 0 ) ),
		group( 'two-nodes', nodes.map( ( node ) => small( at2.get( node ).x, at2.get( node ).y, node, { cls: 'rec' } ) ) ),
		before.steps.map( ( step, i ) => small( at2.get( step.node ?? step.leaf ).x, at2.get( step.node ?? step.leaf ).y, step.node ?? step.leaf, { id: `b${ i }`, fill: step.kind === 'node' ? C.sun : C.bounce, stroke: C.ink } ) ),
	] ) );

	// under the binary tree: a step is a read that the next one waits for, so there is a stall for each

	const stalls = ( y, words, count, fill ) => [
		text( SAFE.x, y + 27, words, { size: 26, weight: 700 } ),
		group( undefined, Array.from( { length: count }, ( _, i ) => rect( SAFE.x + 200 + i * 50, y, 42, 36, { cls: 'stall', fill, 'fill-opacity': 0.3, stroke: fill, sw: 2.5, rx: 5 } ) ) ),
	];

	d.add( group( 'stalls', [
		group( 'stalls-two', stalls( 800, 'Two children', binarySteps, C.warn ) ),
		group( 'stalls-four', [
			stalls( 850, 'Four children', after.nodes, C.good ),
			text( SAFE.x + 200 + after.nodes * 50 + 16, 877, 'half the stalls', { id: 'half', size: 28, weight: 900, fill: C.good } ),
		] ),
	] ) );

	// ---- right: the same tree again, which collapses. Where each node of it goes: a node that stays a node and
	// a leaf move to their place in the wide tree, and the others move into the wide node that takes them in.

	const wideOf = new Map( wides.map( ( node ) => [ node.binary, node ] ) );
	const leafSlot = new Map( wides.flatMap( ( node ) => node.children.filter( ( child ) => child.leaf ).map( ( child ) => [ child.leaf, child ] ) ) );

	const goal = ( node ) => {

		if ( isLeaf( node ) ) return at4.get( leafSlot.get( node ) );
		while ( ! wideOf.has( node ) ) node = node.parent;
		return at4.get( wideOf.get( node ) );

	};

	d.add( group( 'right', [
		title( 'four', RX, SAFE.right, 'Four children', depthOf( wide, wideKids ), after.nodes, C.good ),
		ruler( 'four-ruler', RX - 26, depthOf( wide, wideKids ) ),
		group( 'four-edges-before', edges( SHIFT ) ),
		group( 'four-edges', wides.flatMap( ( node ) => node.children.map( ( child, i ) => line( slotX( at4.get( node ).x, i ), at4.get( node ).y + 14, at4.get( child.node ?? child ).x, at4.get( child.node ?? child ).y - ( child.node ? 14 : 10 ), { stroke: C.kids[ i ], sw: 2.5, opacity: 0.55 } ) ) ) ),
		nodes.map( ( node ) => small( at2.get( node ).x + SHIFT, at2.get( node ).y, node, { id: `n${ node.id }`, cls: 'moving' } ) ),
		wides.map( ( node ) => record( at4.get( node ).x, at4.get( node ).y, node.children.length, { id: `w${ node.id }`, cls: 'fat' } ) ),
		after.steps.map( ( step, i ) => step.kind === 'node'
			? rect( at4.get( step.wide ).x - 35, at4.get( step.wide ).y - 19, 70, 38, { id: `a${ i }`, stroke: C.good, sw: 5, rx: 8 } )
			: small( at4.get( leafSlot.get( step.leaf ) ).x, at4.get( leafSlot.get( step.leaf ) ).y, step.leaf, { id: `a${ i }`, fill: C.bounce, stroke: C.ink } ) ),
	] ) );

	// ---- right, below the wide tree: the scene, the ray, and the four boxes of the root

	const v = view( 1150, 548, 583, 328 ), tested = after.steps[ 0 ];

	d.add( group( 'scene', [
		rect( 1150 - 28, 540, 583 + 40, 344, { fill: '#101318', stroke: C.edge, sw: 2, rx: 10 } ),
		scene.map( ( item ) => v.triangle( item ) ),
		line( ...v.point( aRay.origin ), ...v.point( pointAt( aRay, before.t ) ), { id: 'ray', stroke: C.bounce, sw: 4, draw: true } ),
		circle( ...v.point( aRay.origin ), 8, { fill: C.bounce } ),
		circle( ...v.point( pointAt( aRay, before.t ) ), 8, { id: 'hit', fill: C.ink, stroke: C.good, sw: 4 } ),
	] ) );

	d.add( group( 'boxes', wide.children.map( ( child, i ) => v.box( child, { cls: 'box', stroke: C.kids[ i ], sw: 4, fill: C.kids[ i ], 'fill-opacity': 0.1 } ) ) ) );
	d.add( group( 'entries', tested.dist.map( ( t, i ) => t < 0 ? '' : circle( ...v.point( pointAt( aRay, t ) ), 9, { fill: C.kids[ i ], stroke: C.ground, sw: 3 } ) ) ) );

	// ---- left, once the binary tree has gone: the four boxes of one node, tested as one vec4

	const SLOT = ( LX + LW + 20 - SAFE.x ) / 4, slotMid = ( i ) => SAFE.x + ( i + 0.5 ) * SLOT;
	const mini = { w: 160, h: 160 * ( wide.max[ 1 ] - wide.min[ 1 ] ) / ( wide.max[ 0 ] - wide.min[ 0 ] ) }, MY = 268;
	const scale = mini.w / ( wide.max[ 0 ] - wide.min[ 0 ] );

	d.add( text( SAFE.x, 216, 'Four boxes, one step', { id: 'step-title', size: 44, weight: 900 } ) );

	d.add( group( 'slots', wide.children.map( ( child, i ) => group( undefined, [
		rect( SAFE.x + i * SLOT + 4, MY, SLOT - 8, mini.h + 56, { fill: C.kids[ i ], 'fill-opacity': 0.14, stroke: C.kids[ i ], sw: 3, rx: 10 } ),
		rect( slotMid( i ) - mini.w / 2, MY + 28, mini.w, mini.h, { stroke: C.faint, sw: 2, rx: 2 } ),
		rect( slotMid( i ) - mini.w / 2 + ( child.min[ 0 ] - wide.min[ 0 ] ) * scale, MY + 28 + ( wide.max[ 1 ] - child.max[ 1 ] ) * scale, ( child.max[ 0 ] - child.min[ 0 ] ) * scale, ( child.max[ 1 ] - child.min[ 1 ] ) * scale, { fill: C.kids[ i ], 'fill-opacity': 0.6, stroke: C.kids[ i ], sw: 2.5, rx: 2 } ),
	], { cls: 'slot' } ) ) ) );

	const LANE = MY + mini.h + 56, VY = LANE + 88;

	d.add( group( 'lanes', wide.children.map( ( child, i ) => arrow( slotMid( i ), LANE + 10, slotMid( i ), VY - 8, { stroke: C.kids[ i ], sw: 4 } ) ) ) );

	d.add( group( 'vec', [
		panel( SAFE.x + 4, VY, SLOT * 4 - 8, 140 ),
		text( SAFE.x + 32, VY + 46, 'vec4f', { size: 28, weight: 700, fill: C.sun, mono: true } ),
		text( SAFE.x + 136, VY + 46, 'where the ray enters each box', { size: 24, fill: C.dim } ),
		rect( SAFE.x + 4, VY, SLOT * 4 - 8, 140, { id: 'vec-on', stroke: C.sun, sw: 4, rx: 14 } ),
	] ) );

	d.add( group( 'values', tested.dist.map( ( t, i ) => text( slotMid( i ), VY + 110, t < 0 ? 'miss' : t.toFixed( 1 ), { cls: 'value', size: 40, weight: 700, anchor: 'middle', mono: true, fill: t < 0 ? C.faint : C.kids[ i ] } ) ) ) );

	const CY = 704, CW = SLOT * 4 - 8;

	d.add( group( 'credit', [
		panel( SAFE.x + 4, CY, CW, 176, { accent: C.sun } ),
		text( SAFE.x + 40, CY + 58, 'Wald, Benthin, Boulos', { size: 34, weight: 700 } ),
		text( SAFE.x + CW - 24, CY + 58, '2008', { size: 34, weight: 700, fill: C.sun, anchor: 'end', mono: true } ),
		text( SAFE.x + 40, CY + 100, 'Getting Rid of Packets: multi-branching BVHs', { size: 26, fill: C.dim } ),
		group( 'simd', [
			rect( SAFE.x + 40, CY + 122, 170, 40, { stroke: C.dim, sw: 2, rx: 8 } ),
			text( SAFE.x + 125, CY + 150, 'CPU SIMD', { size: 24, weight: 700, anchor: 'middle', mono: true } ),
		] ),
		group( 'gpu', [
			arrow( SAFE.x + 222, CY + 142, SAFE.x + 272, CY + 142, { stroke: C.sun } ),
			rect( SAFE.x + 284, CY + 122, 296, 40, { fill: C.sun, 'fill-opacity': 0.16, stroke: C.sun, sw: 2, rx: 8 } ),
			text( SAFE.x + 432, CY + 150, 'a GPU thread, vec4', { size: 24, weight: 700, anchor: 'middle', mono: true } ),
		] ),
	] ) );

	// ---- when

	const morph = d.cue( 'we use four', - 0.1 ), deep = d.cue( 'half as deep' ), steps = d.cue( 'half as many steps', - 0.3 ), once = d.cue( 'four boxes at once', - 0.3 );

	tl.show( '#two', 0.2, { x: - 24 } );
	tl.show( '#two-edges', 0.4 );
	tl.show( '#two-nodes .rec', 0.4, { stagger: 0.012, scale: 0.4 } );

	// the same tree at the right, and then it collapses

	tl.show( '#four-edges-before', d.cue( 'Instead of' ) );
	tl.show( '.moving', d.cue( 'Instead of' ), { stagger: 0.012, scale: 0.4 } );
	tl.hide( '#four-edges-before', morph, { duration: 0.25 } );

	for ( const node of nodes ) {

		const from = at2.get( node ), to = goal( node ), stays = isLeaf( node );

		tl.to( `#n${ node.id }`, { x: to.x - from.x - SHIFT, y: to.y - from.y, duration: 0.9, ease: 'power2.inOut' }, morph );
		if ( ! stays ) tl.to( `#n${ node.id }`, { opacity: 0, duration: 0.3 }, morph + 0.6 );

	}

	tl.show( '.fat', morph + 0.6, { duration: 0.3, scale: 0.5 } );
	tl.show( '#four-edges', morph + 0.8 );
	tl.show( '#four', morph + 0.3, { x: - 24 } );

	// half as deep, and half the steps

	tl.show( '#two-levels, #four-levels', deep, { y: - 12 } );
	tl.show( '#two-ruler, #four-ruler', deep - 0.2 );

	tl.show( '#scene', d.cue( 'so a ray', - 0.2 ) );
	tl.draw( '#ray', d.cue( 'so a ray' ), { duration: 0.7 } );
	tl.show( '#hit', d.cue( 'so a ray', 0.7 ), { scale: 0.3 } );

	before.steps.forEach( ( step, i ) => tl.show( `#b${ i }`, steps + i * 0.1, { duration: 0.15, scale: 0.5 } ) );
	after.steps.forEach( ( step, i ) => tl.show( `#a${ i }`, steps + i * 0.1, { duration: 0.15, scale: 0.5 } ) );
	tl.show( '#two-steps', steps + before.steps.length * 0.1, { y: - 12 } );
	tl.show( '#four-steps', steps + after.steps.length * 0.1, { y: - 12 } );

	// four boxes at once

	tl.show( '#boxes .box', once + 0.4, { duration: 0.3 } );
	tl.pulse( `#w${ wide.id }`, once + 0.7, { amount: 1.5 } );

	// a stall for every step: half of them

	tl.show( '#stalls-two', d.cue( 'Every one of those steps' ), { duration: 0.2 } );
	tl.show( '#stalls-two .stall', d.cue( 'Every one of those steps' ), { stagger: 0.07, duration: 0.2, scale: 0.5 } );
	tl.show( '#stalls-four', d.cue( 'so half the steps' ), { duration: 0.2 } );
	tl.show( '#stalls-four .stall', d.cue( 'so half the steps' ), { stagger: 0.07, duration: 0.2, scale: 0.5 } );
	tl.pulse( '#two-steps, #four-steps', d.cue( 'so half the steps' ), { amount: 1.25 } );
	tl.show( '#half', d.cue( 'half the stalls' ), { x: - 16 } );

	// the binary tree makes room for one step, looked at closely

	const close = d.cue( 'GPUs are good', 0.2 );

	tl.hide( '#left, #stalls', close - 0.3 );
	tl.show( '#step-title', close + 0.1, { x: - 24 } );
	tl.show( '#slots .slot', close + 0.2, { duration: 0.3, y: 16 } );

	tl.show( '#vec', close + 0.4, { y: 16 } );
	tl.set( '#vec-on', { opacity: 0 }, 0 );
	tl.show( '#lanes', d.cue( 'four of the same thing' ), { duration: 0.5, y: - 30 } );
	tl.show( '#values .value', d.cue( 'at the same time' ), { duration: 0.3, y: - 14 } );
	tl.show( '#entries', d.cue( 'at the same time' ), { duration: 0.3, scale: 0.4 } );

	tl.show( '#credit', d.cue( 'This is the multi-branching' ), { y: 16 } );
	tl.show( '#simd', d.cue( 'built for CPU SIMD' ), { x: - 16 } );
	tl.show( '#gpu', d.cue( 'It maps', 0.4 ), { x: - 16 } );
	tl.to( '#vec-on', { opacity: 1, duration: 0.4 }, d.cue( 'working with a vec4' ) );

}
