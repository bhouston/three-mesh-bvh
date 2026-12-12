// The question the library answers, on real triangles: what does this ray hit? Then the result of the video, 2×.

import { build, isLeaf, nodesOf, pointAt, ray, traceBinary, view } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, rect, text } from '../shared/draw.js';
import { fittedScene } from './_intro.js';

export default function ( d ) {

	const { tl } = d;

	// a scene as wide as the frame: its triangles are moved so that the box of the root is the world

	const { scene, width: W, height: H } = fittedScene( { seed: 11, count: 46, width: 28, height: 9, size: 0.52 } );
	const root = build( scene, { targetLeafSize: 2 } );
	const v = view( SAFE.x, 246, SAFE.w, 644, W, H );

	d.add( group( 'name', [
		text( SAFE.x, 212, 'three-mesh-bvh', { size: 44, weight: 700, mono: true } ),
		text( SAFE.x + 400, 212, [[ 'ray queries for three.js', C.dim ]], { size: 30 } ),
	] ) );

	// the boxes of the tree, a level at a time, under the triangles

	const nodes = nodesOf( root ), depth = Math.max( ...nodes.map( ( node ) => node.depth ) );

	d.add( group( 'boxes', Array.from( { length: depth + 1 }, ( _, level ) => group( null, nodes.filter( ( node ) => node.depth === level ).map( ( node ) => v.box( node, { stroke: isLeaf( node ) ? C.sun : C.ink, sw: Math.max( 1.5, 3.5 - level * 0.5 ), opacity: isLeaf( node ) ? 0.75 : Math.max( 0.3, 0.8 - level * 0.12 ) } ) ), { cls: 'level' } ) ) ) );

	d.add( group( 'tris', scene.map( ( item ) => v.triangle( item, { cls: 'tri' } ) ) ) );

	// a fan of rays from one point, each traced through the tree and drawn as far as its first hit

	const origin = [ W * 0.43, H * 0.13 ], count = 24, main = 5;
	const fan = Array.from( { length: count }, ( _, i ) => {

		const angle = ( 8 + 360 * i / count ) * Math.PI / 180;
		const aRay = ray( origin, [ Math.cos( angle ), Math.sin( angle ) ] ), found = traceBinary( root, aRay );

		// a ray that hits nothing leaves the frame
		const exit = Math.min( ...[ ( ( aRay.direction[ 0 ] > 0 ? W : 0 ) - origin[ 0 ] ) / aRay.direction[ 0 ], ( ( aRay.direction[ 1 ] > 0 ? H : 0 ) - origin[ 1 ] ) / aRay.direction[ 1 ] ].filter( ( t ) => t > 0 ) );

		return { aRay, found, end: v.point( pointAt( aRay, found.hit ? found.t : exit ) ) };

	} );

	const from = v.point( origin );
	const drawRay = ( { found, end }, opts ) => line( from[ 0 ], from[ 1 ], end[ 0 ], end[ 1 ], { stroke: C.bounce, draw: true, opacity: found.hit ? 0.9 : 0.35, ...opts } );

	d.add( group( 'hit-tris', fan.filter( ( item, i ) => item.found.hit && i !== main ).map( ( item ) => v.triangle( item.found.hit, { fill: C.bounce, 'fill-opacity': 0.35, stroke: C.bounce, sw: 2, cls: 'lit' } ) ) ) );
	d.add( group( 'fan', fan.map( ( item, i ) => i === main ? '' : drawRay( item, { sw: 3, cls: 'ray' } ) ) ) );
	d.add( group( 'fan-dots', fan.filter( ( item, i ) => item.found.hit && i !== main ).map( ( item ) => circle( item.end[ 0 ], item.end[ 1 ], 6, { fill: C.bounce, cls: 'dot' } ) ) ) );

	d.add( v.triangle( fan[ main ].found.hit, { id: 'main-tri', fill: C.sun, 'fill-opacity': 0.5, stroke: C.sun, sw: 3 } ) );
	d.add( drawRay( fan[ main ], { id: 'main-ray', sw: 6, opacity: 1 } ) );
	d.add( circle( fan[ main ].end[ 0 ], fan[ main ].end[ 1 ], 11, { id: 'main-dot', fill: C.sun, stroke: C.ground, sw: 3 } ) );
	d.add( circle( from[ 0 ], from[ 1 ], 13, { id: 'eye', fill: C.bounce, stroke: C.ground, sw: 4 } ) );

	// the result

	const px = 330, py = 330, pw = 1260, ph = 400, bx = px + 600, unit = 280;

	d.add( group( 'result', [
		rect( px, py, pw, ph, { fill: C.ground, 'fill-opacity': 0.9, stroke: C.edge, sw: 2, rx: 20 } ),
		text( px + 300, py + 295, [[ '2×', C.good ]], { id: 'twice', size: 300, weight: 900, anchor: 'middle' } ),
		text( bx, py + 92, 'GPU ray queries', { size: 40, weight: 700 } ),
		group( 'bar-before', [
			rect( bx, py + 140, unit, 64, { fill: C.faint, rx: 8, cls: 'bar' } ),
			text( bx + unit + 24, py + 183, [[ 'before', C.dim ]], { size: 30 } ),
		] ),
		group( 'bar-after', [
			rect( bx, py + 232, unit * 2, 64, { fill: C.good, rx: 8, cls: 'bar' } ),
			text( bx + unit * 2 - 24, py + 275, [[ 'after', C.ground ]], { size: 30, weight: 700, anchor: 'end' } ),
		] ),
	] ) );

	tl.show( '#tris .tri', 0.15, { stagger: 0.012, scale: 0.6 } );
	tl.show( '#name', 0.3, { x: - 24 } );

	tl.show( '#boxes .level', d.cue( 'library' ), { duration: 0.5, stagger: 0.22 } );

	const ask = d.cue( 'what does this ray hit' );

	tl.show( '#eye', ask - 0.3, { scale: 0.3 } );
	tl.draw( '#main-ray', ask, { duration: 0.7, ease: 'power1.in' } );
	tl.show( '#main-dot', ask + 0.7, { duration: 0.2, scale: 0.3 } );
	tl.show( '#main-tri', ask + 0.7, { duration: 0.25 } );
	tl.pulse( '#main-tri', ask + 0.95, { amount: 1.35 } );

	const more = d.cue( 'hit?', 0.25 );

	tl.draw( '#fan .ray', more, { duration: 0.45, stagger: 0.025, ease: 'power1.in' } );
	tl.show( '#fan-dots .dot, #hit-tris .lit', more + 0.45, { duration: 0.3, stagger: 0.02 } );

	const doubled = d.cue( 'doubled the performance', - 0.15 );

	tl.to( '#tris, #boxes, #fan, #fan-dots, #hit-tris, #main-tri, #main-ray, #main-dot, #eye', { opacity: 0.22, duration: 0.5 }, doubled );
	tl.show( '#result', doubled, { duration: 0.4, scale: 0.92 } );
	tl.fromTo( '#bar-before .bar', { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.4, ease: 'power2.out' }, doubled + 0.2 );
	tl.fromTo( '#bar-after .bar', { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.8, ease: 'power2.out' }, doubled + 0.5 );
	tl.pulse( '#twice', doubled + 0.7, { amount: 1.1 } );

}
