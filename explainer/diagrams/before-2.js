// The loop before: children entered in a guessed order, leaves of about ten triangles read through the
// index buffer, and the whole hit written at every closer triangle. One real ray through one real tree.

import { build, isLeaf, layoutTree, makeScene, nodesOf, pointAt, random, ray, traceBinary, view } from '../shared/bvh2d.js';
import { C, SAFE, arrow, circle, code, group, line, rect, strip } from '../shared/draw.js';
import { text } from './_wide.js';

export default function ( d ) {

	const { tl } = d;
	const LEFT = SAFE.x, LEFT_W = 814, RIGHT = 950, RIGHT_W = SAFE.right - RIGHT;

	// the scene, its tree with leaves of up to ten triangles, and a ray that points the positive way on both axes

	const scene = makeScene( { count: 50, seed: 2 } );
	const root = build( scene, { targetLeafSize: 10 } ), nodes = nodesOf( root );
	const angle = 27.5 * Math.PI / 180, aRay = ray( [ 1.9, 0.15 ], [ Math.cos( angle ), Math.sin( angle ) ] );
	const trace = traceBinary( root, aRay ), steps = trace.steps;

	// the leaf in which the hit is found, the triangles of it that were closer, in order, and the last of them

	const hitStep = steps.findLast( ( step ) => step.kind === 'leaf' && step.tests.some( ( test ) => test.closer ) );
	const hitLeaf = hitStep.leaf, closer = hitStep.tests.filter( ( test ) => test.closer );

	// ---- left, top: the loop

	const loop = code( LEFT, 170, [
		'let hitLeft  = intersectsBounds( ray, node.leftBounds );',
		'let hitRight = intersectsBounds( ray, node.rightBounds );',
		'let leftToRight = ray.direction[ splitAxis ] >= 0.0;',
		'// push the far child, then the near one',
	], { id: 'loop', size: 22, w: LEFT_W } );

	d.add( group( 'a', loop.svg ) );

	// ---- left, middle: a leaf, its indices, and the three vertices of one triangle somewhere in the vertex buffer

	const count = hitLeaf.triangles.length, picked = hitLeaf.triangles.indexOf( trace.hit );
	const indexW = LEFT_W / ( count * 3 ), VERTS = 44, vertW = LEFT_W / VERTS;
	const rand = random( 11 ), spots = [ 4 + Math.floor( rand() * 6 ), 19 + Math.floor( rand() * 6 ), 34 + Math.floor( rand() * 6 ) ];
	const IY = 470, VY = 578, CELL = 38;

	d.add( group( 'b', [
		group( 'leaf-chip', [
			rect( LEFT, 388, 286, 46, { fill: C.panel, stroke: C.warn, sw: 2.5, rx: 8 } ),
			text( LEFT + 143, 421, [ 'leaf  ', [ `${ count } triangles`, C.ink ]], { size: 26, weight: 700, anchor: 'middle', fill: C.warn } ),
		] ),
		group( 'index', [
			text( LEFT + LEFT_W, 456, 'index buffer', { size: 24, fill: C.dim, anchor: 'end' } ),
			Array.from( { length: count * 3 }, ( _, i ) => rect( LEFT + i * indexW + ( i % 3 === 0 ? 3 : 1 ), IY, indexW - ( i % 3 === 0 ? 4 : 2 ), CELL, { fill: C.panel, stroke: C.faint, sw: 2, rx: 3 } ) ),
		] ),
		arrow( LEFT + 30, 436, LEFT + 30, IY - 4, { id: 'to-index', stroke: C.warn } ),
		group( 'index-on', [ 0, 1, 2 ].map( ( k ) => rect( LEFT + ( picked * 3 + k ) * indexW + ( k === 0 ? 3 : 1 ), IY, indexW - ( k === 0 ? 4 : 2 ), CELL, { fill: C.sun, stroke: C.sun, sw: 2, rx: 3 } ) ) ),
		group( 'verts', [
			text( LEFT + LEFT_W, VY + CELL + 32, 'vertex buffer', { size: 24, fill: C.dim, anchor: 'end' } ),
			Array.from( { length: VERTS }, ( _, i ) => rect( LEFT + i * vertW + 1, VY, vertW - 2, CELL, { fill: C.panel, stroke: C.faint, sw: 2, rx: 3 } ) ),
		] ),
		spots.map( ( spot, k ) => group( `read${ k }`, [
			arrow( LEFT + ( picked * 3 + k + 0.5 ) * indexW, IY + CELL + 4, LEFT + ( spot + 0.5 ) * vertW, VY - 5, { stroke: C.bounce } ),
			rect( LEFT + spot * vertW + 1, VY, vertW - 2, CELL, { fill: C.bounce, stroke: C.bounce, sw: 2, rx: 3 } ),
		] ) ),
		text( LEFT, VY + CELL + 32, [[ '4 reads', C.warn ], ' per triangle' ], { id: 'reads', size: 26, weight: 700, fill: C.dim } ),
	] ) );

	// ---- left, bottom: the hit, written whole each time

	const HY = 724;
	const hit = strip( LEFT, HY, LEFT_W, [
		{ n: 1, label: 'dist', sub: 'f32', color: C.sun },
		{ n: 3, label: 'normal', sub: 'vec3f', color: C.bounce },
		{ n: 1, label: 'side', sub: 'f32', color: C.violet },
		{ n: 3, label: 'barycentric', sub: 'vec3f', color: C.good },
		{ n: 4, label: 'indices', sub: 'vec4u', color: C.dim },
	], { id: 'hit', h: 76 } );

	d.add( group( 'c', [
		text( LEFT, HY - 22, 'The hit', { id: 'hit-title', size: 30, weight: 700 } ),
		group( 'written', [
			text( LEFT + LEFT_W - 66, HY - 22, 'written', { size: 26, fill: C.dim, anchor: 'end' } ),
			text( LEFT + LEFT_W - 26, HY - 20, '0', { id: 'writes', size: 40, weight: 900, fill: C.warn, anchor: 'end', mono: true } ),
			text( LEFT + LEFT_W, HY - 21, '×', { size: 34, weight: 900, fill: C.warn, anchor: 'end' } ),
		] ),
		hit.svg,
		rect( LEFT - 6, HY - 6, LEFT_W + 12, 88, { id: 'hit-flash', stroke: C.warn, sw: 4, rx: 12 } ),
	] ) );

	// ---- right, top: the scene

	const v = view( RIGHT, 170, RIGHT_W, RIGHT_W * 9 / 16 ), [ ox, oy ] = v.point( aRay.origin ), [ hx, hy ] = v.point( pointAt( aRay, trace.t ) );

	d.add( group( 'scene', [
		rect( RIGHT, 170, RIGHT_W, RIGHT_W * 9 / 16, { fill: '#101318', stroke: C.edge, sw: 2, rx: 10 } ),
		scene.map( ( item ) => v.triangle( item ) ),
	] ) );

	// what each step of the loop tested: two child boxes at a node, with the one the guess enters first marked,
	// or the triangles of a leaf

	const stepSvg = steps.map( ( step, i ) => {

		if ( step.kind === 'leaf' ) return group( `st${ i }`, [
			step.leaf.triangles.map( ( item ) => v.triangle( item, { fill: '#6b7480', stroke: C.ink } ) ),
			v.box( step.leaf, { stroke: C.warn, sw: 4 } ),
		] );

		const first = step.node[ step.first ], second = step.node[ step.first === 'left' ? 'right' : 'left' ];
		const [ fx, fy ] = v.point( [ first.min[ 0 ], first.max[ 1 ] ] );
		const hitSecond = step[ step.first === 'left' ? 'right' : 'left' ] >= 0, hitFirst = step[ step.first ] >= 0;

		return group( `st${ i }`, [
			v.box( second, { stroke: hitSecond ? C.ink : C.faint, sw: 3, dash: hitSecond ? undefined : '8 8' } ),
			v.box( first, { stroke: C.sun, sw: 5, dash: hitFirst ? undefined : '8 8', fill: C.sun, 'fill-opacity': 0.07 } ),
			rect( fx, fy - 34, 62, 34, { fill: C.sun, rx: 6 } ),
			text( fx + 31, fy - 9, '1st', { size: 24, weight: 900, fill: C.ground, anchor: 'middle' } ),
		] );

	} );

	d.add( stepSvg );

	// the ray: where it points, and, once the leaf is reached, how far it gets

	const [ ex, ey ] = v.point( pointAt( aRay, Math.min( ( 15.9 - aRay.origin[ 0 ] ) / aRay.direction[ 0 ], ( 8.9 - aRay.origin[ 1 ] ) / aRay.direction[ 1 ] ) ) );

	d.add( line( ox, oy, ex, ey, { id: 'aim', stroke: C.bounce, sw: 3, opacity: 0.45, draw: true } ) );
	d.add( line( ox, oy, hx, hy, { id: 'ray', stroke: C.bounce, sw: 5, draw: true } ), circle( ox, oy, 9, { id: 'eye', fill: C.bounce } ) );

	// the triangles that were closer, in the order they were found, and the one that is read in the middle beat

	d.add( closer.map( ( test, k ) => group( `closer${ k }`, [
		v.triangle( test.triangle, { fill: C.good, stroke: C.ink, sw: 2.5 } ),
		circle( ...v.point( pointAt( aRay, test.t ) ), 8, { fill: C.ink, stroke: C.good, sw: 4 } ),
	] ) ) );
	d.add( group( 'picked', [
		v.triangle( trace.hit, { fill: C.sun, stroke: C.ink, sw: 2.5 } ),
		trace.hit.points.map( ( point ) => circle( ...v.point( point ), 8, { fill: C.bounce, stroke: C.ground, sw: 2 } ) ),
	] ) );
	d.add( circle( hx, hy, 10, { id: 'hit-dot', fill: C.ink, stroke: C.good, sw: 5 } ) );

	// ---- right, bottom: the tree, and the records the ray read

	const places = layoutTree( root, ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ], { x: RIGHT, y: 716, w: RIGHT_W, levelH: 41 } );
	const record = ( node, opts ) => rect( places.get( node ).x - 24, places.get( node ).y - 13, 48, 26, { rx: 5, sw: 2.5, ...opts } );

	d.add( group( 'tree', [
		nodes.filter( ( node ) => node.parent ).map( ( node ) => line( places.get( node.parent ).x, places.get( node.parent ).y, places.get( node ).x, places.get( node ).y, { stroke: C.edge, sw: 3 } ) ),
		nodes.map( ( node ) => record( node, { fill: C.panel, stroke: isLeaf( node ) ? C.warn : C.dim } ) ),
	] ) );

	d.add( steps.map( ( step, i ) => record( step.node ?? step.leaf, { id: `rec${ i }`, fill: step.kind === 'leaf' ? C.warn : C.sun, stroke: C.ink } ) ) );

	// ---- when

	const start = d.cue( 'ordered by a guess' ), leaves = d.cue( 'Leaves held' ), every = d.cue( 'And every time' ), clean = d.cue( 'clean, standard design' );
	const each = ( leaves - 0.5 - start ) / steps.length;

	tl.show( '#loop', 0.2, { x: - 24 } );
	tl.show( '#scene', 0.2 );
	tl.show( '#tree', 0.5 );
	tl.show( '#eye', 0.6, { scale: 0.3 } );
	tl.draw( '#aim', 0.7, { duration: 0.8 } );
	tl.draw( '#ray', start + steps.indexOf( hitStep ) * each, { duration: 0.4 } );
	tl.set( '#hit-flash', { opacity: 0 }, 0 );
	tl.highlight( loop, 2, d.cue( 'guess', - 0.2 ) );

	steps.forEach( ( step, i ) => {

		const at = start + i * each;

		tl.show( `#st${ i }`, at, { duration: 0.25 } );
		tl.show( `#rec${ i }`, at, { duration: 0.25, scale: 0.5 } );
		if ( step !== hitStep ) tl.hide( `#st${ i }`, Math.min( at + each, leaves - 0.3 ), { duration: 0.25 } );

	} );

	// the leaf: one triangle of it is read

	tl.to( '#a', { opacity: 0.3, duration: 0.4 }, leaves - 0.2 );
	tl.show( '#leaf-chip', leaves, { x: - 24 } );
	tl.show( '#picked', d.cue( 'each reached' ), { scale: 0.6 } );
	tl.show( '#index', d.cue( 'each reached', 0.1 ) );
	tl.show( '#to-index', d.cue( 'index buffer', - 0.2 ) );
	tl.show( '#index-on', d.cue( 'index buffer' ), { scale: 0.5 } );
	tl.show( '#verts', d.cue( 'three separate', - 0.4 ) );
	spots.forEach( ( spot, k ) => tl.show( `#read${ k }`, d.cue( 'three separate' ) + k * 0.3, { duration: 0.3 } ) );
	tl.show( '#reads', d.cue( 'vertex reads', 0.2 ), { x: - 24 } );

	// the hit: written at every closer triangle

	tl.to( '#b', { opacity: 0.3, duration: 0.4 }, every - 0.1 );
	tl.hide( '#picked', every - 0.1 );
	tl.show( '#hit-title, #hit', every, { y: 16 } );
	tl.show( '#written', d.cue( 'triangle was closer', - 0.2 ) );
	tl.show( '#hit-dot', d.cue( 'triangle was closer' ) + ( closer.length - 1 ) * 0.5, { scale: 0.3 } );

	closer.forEach( ( item, k ) => {

		const at = d.cue( 'triangle was closer' ) + k * 0.5;

		tl.show( `#closer${ k }`, at, { duration: 0.2, scale: 1.6 } );
		if ( k < closer.length - 1 ) tl.to( `#closer${ k }`, { opacity: 0.35, duration: 0.3 }, at + 0.5 );
		tl.to( '#writes', { textContent: k + 1, duration: 0.01, snap: { textContent: 1 } }, at );
		tl.to( '#hit-flash', { keyframes: [ { opacity: 1, duration: 0.05 }, { opacity: 0, duration: 0.4 } ] }, at );

	} );

	[ 'distance', 'normal', 'side', 'barycentric', 'indices' ].forEach( ( word, i ) => tl.pulse( `#hit-f${ i }`, d.cue( word ), { amount: i === 0 || i === 2 ? 1.2 : 1.07, duration: 0.45 } ) );

	// all of it: a clean, standard design

	tl.to( '#a, #b', { opacity: 1, duration: 0.5 }, clean );
	tl.highlight( loop, null, clean );

}
