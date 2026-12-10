// The four techniques run into one loop, the loop gets twice as fast, and that can be spent three ways.

import { build, isLeaf, nodesOf, pointAt, ray, traceBinary, view } from '../shared/bvh2d.js';
import { C, SAFE, arrow, circle, group, line, path, rect, text } from '../shared/draw.js';
import { TECHNIQUES, fittedScene, technique } from './_intro.js';

export default function ( d ) {

	const { tl } = d;

	// the loop, in the middle: a ray through a small tree

	const bx = 650, by = 340, bw = 540, bh = 410, cy = by + bh / 2;
	const { scene, width, height } = fittedScene( { seed: 4, count: 16, width: 15, height: 8, size: 0.6 } ), root = build( scene, { targetLeafSize: 2 } );
	const v = view( bx + 36, by + 70, bw - 72, 250, width, height );
	const aRay = ray( [ 0.15, height * 0.2 ], [ 1, 0.15 ] ), found = traceBinary( root, aRay );
	const from = v.point( aRay.origin ), to = v.point( pointAt( aRay, found.t ) );

	d.add( group( 'loop', [
		rect( bx, by, bw, bh, { fill: C.panel, stroke: C.sun, sw: 4, rx: 20 } ),
		text( bx + bw / 2, by + 44, [[ 'the inner loop', C.sun ]], { size: 24, mono: true, anchor: 'middle' } ),
		group( 'loop-tree', [
			nodesOf( root ).map( ( node ) => v.box( node, { stroke: isLeaf( node ) ? C.dim : C.ink, sw: isLeaf( node ) ? 1.5 : 2.5, opacity: isLeaf( node ) ? 0.5 : 0.8 - node.depth * 0.1 } ) ),
			scene.map( ( item ) => v.triangle( item, item === found.hit ? { fill: C.sun, stroke: C.sun } : {} ) ),
		] ),
		line( from[ 0 ], from[ 1 ], to[ 0 ], to[ 1 ], { id: 'loop-ray', stroke: C.bounce, sw: 5, draw: true } ),
		circle( from[ 0 ], from[ 1 ], 8, { fill: C.bounce } ),
		circle( to[ 0 ], to[ 1 ], 8, { id: 'loop-hit', fill: C.sun, stroke: C.ground, sw: 2 } ),
		text( bx + bw / 2, by + bh - 38, 'trace a ray through a BVH', { id: 'loop-name', size: 34, weight: 700, anchor: 'middle' } ),
	] ) );

	d.add( text( bx + bw / 2, by - 36, [[ '2×', C.good ]], { id: 'twice', size: 150, weight: 900, anchor: 'middle' } ) );

	// the techniques, on the left, and their way into the loop

	const mw = 380, mh = 166, step = ( SAFE.h - mh ) / 3;

	TECHNIQUES.forEach( ( { key, title }, i ) => {

		const y = SAFE.y + i * step, drawn = technique( key, { x: SAFE.x + 16, y: y + 48, w: mw - 32, h: mh - 60 }, { k: 0.55, animate: false } );

		d.add( path( `M ${ SAFE.x + mw } ${ y + mh / 2 } C ${ SAFE.x + mw + 110 } ${ y + mh / 2 } ${ bx - 110 } ${ cy + ( i - 1.5 ) * 44 } ${ bx } ${ cy + ( i - 1.5 ) * 44 }`, { cls: 'link', stroke: C.bounce, sw: 4, draw: true } ) );

		d.add( group( `m${ i }`, [
			rect( SAFE.x, y, mw, mh, { fill: C.panel, stroke: C.edge, sw: 2, rx: 12 } ),
			rect( SAFE.x, y, mw, mh, { stroke: C.good, sw: 4, rx: 12, cls: 'cheaper' } ),
			text( SAFE.x + 18, y + 34, title, { size: 26, weight: 700 } ),
			drawn.room, drawn.light, drawn.things, drawn.rays, drawn.shadows, drawn.ends, drawn.marks,
		], { cls: 'mini' } ) );

	} );

	// what the time that is saved buys

	const ox = 1380, ow = SAFE.right - ox, oh = 196, ostep = ( SAFE.h - oh ) / 2;
	const fan = ( x, y ) => [ - 3, - 2, - 1, 0, 1, 2, 3 ].map( ( i ) => line( x, y, x + 118 * Math.cos( i * 0.24 ), y + 118 * Math.sin( i * 0.24 ), { stroke: i % 2 === 0 ? C.good : C.ink, sw: 3.5 } ) ).concat( circle( x, y, 8, { fill: C.ink } ) );
	const bounces = ( x, y ) => [
		path( `M ${ x } ${ y - 44 } L ${ x + 34 } ${ y + 44 } L ${ x + 62 } ${ y - 30 }`, { stroke: C.ink, sw: 4 } ),
		path( `M ${ x + 62 } ${ y - 30 } L ${ x + 90 } ${ y + 44 } L ${ x + 118 } ${ y - 44 }`, { stroke: C.good, sw: 4 } ),
		[[ 34, 44, C.ink ], [ 62, - 30, C.good ], [ 90, 44, C.good ]].map( ( [ dx, dy, fill ] ) => circle( x + dx, y + dy, 7, { fill } ) ),
	];
	const frame = ( x, y ) => [
		rect( x, y - 40, 118, 30, { fill: C.faint, rx: 6 } ),
		rect( x, y + 10, 59, 30, { fill: C.good, rx: 6 } ),
		line( x + 59, y - 52, x + 59, y + 52, { stroke: C.dim, sw: 2, dash: '5 6' } ),
	];

	[[ 'more rays', fan ], [ 'more bounces', bounces ], [ 'lower frame time', frame ]].forEach( ( [ name, picture ], i ) => {

		const y = SAFE.y + i * ostep;

		d.add( group( `out${ i }`, [
			arrow( bx + bw, cy + ( i - 1 ) * 60, ox - 12, y + oh / 2, { stroke: C.good, sw: 4 } ),
			rect( ox, y, ow, oh, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14 } ),
			picture( ox + 30, y + oh / 2 ),
			text( ox + 168, y + oh / 2 + 11, name, { size: 30, weight: 700 } ),
		] ) );

	} );

	tl.show( '.mini', 0.1, { x: - 24, stagger: 0.12 } );
	tl.show( '.cheaper', d.cue( 'every one of them gets cheaper' ), { duration: 0.3, stagger: 0.1 } );

	const shared = d.cue( 'one shared inner loop' );

	tl.draw( '.link', shared, { duration: 0.6, stagger: 0.08 } );
	tl.show( '#loop', shared + 0.4, { scale: 0.9 } );
	tl.show( '#loop-name', d.cue( 'trace a ray', - 0.1 ) );
	tl.draw( '#loop-ray', d.cue( 'trace a ray' ), { duration: 0.9, ease: 'power1.in' } );
	tl.show( '#loop-hit', d.cue( 'trace a ray', 0.9 ), { duration: 0.2, scale: 0.3 } );

	tl.show( '#twice', d.cue( 'Double the speed' ), { duration: 0.35, scale: 0.5 } );
	tl.pulse( '#loop', d.cue( 'Double the speed', 0.2 ), { amount: 1.04 } );

	tl.show( '#out0', d.cue( 'more rays', - 0.1 ), { x: - 24 } );
	tl.show( '#out1', d.cue( 'more bounces', - 0.1 ), { x: - 24 } );
	tl.show( '#out2', d.cue( 'lower frame time', - 0.1 ), { x: - 24 } );

}
