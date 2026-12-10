// What the diagrams of the branch, the leaves and the deferred results share: a badge for a round number,
// and the scene of leaves-1 with what its rays cost at each leaf size.

import { build, collapse, isLeaf, makeScene, nodesOf, random, ray, traceWide, wideChildren } from '../shared/bvh2d.js';
import { C, group, rect, text as plainText, textWidth } from '../shared/draw.js';

// A line of text as draw.js makes it, with its color on the spans too: the style sheet of the edit sets the
// fill of every <text>, which overrides the fill attribute of the element but not that of a span.
export function text( x, y, content, opts = {} ) {

	const fill = opts.fill ?? C.ink;

	return plainText( x, y, [ content ].flat().map( ( part ) => Array.isArray( part ) ? part : [ String( part ), fill ] ), opts );

}

// A round number in a pill with a few words beside it: "+30%  faster".
export function badge( x, y, value, label, { id, fill = C.good, size = 44, h = 72 } = {} ) {

	const valueW = textWidth( value, size, true ), w = valueW + textWidth( label, 28 ) + 78;

	return group( id, [
		rect( x, y, w, h, { fill, 'fill-opacity': 0.14, stroke: fill, sw: 2.5, rx: h / 2 } ),
		text( x + 28, y + h / 2 + size * 0.35, value, { size, weight: 900, fill, mono: true } ),
		text( x + 28 + valueW + 20, y + h / 2 + 10, label, { size: 28, weight: 700 } ),
	] );

}

/**
 * One scene built with each leaf size, and what a few hundred random rays cost in each tree.
 *
 * @returns {{scene: Array<Object>, trees: Array<{target: number, leaves: Array<Object>, wideNodes: number, triangles: number, nodes: number}>}} `triangles` and `nodes` are averages per ray.
 */
export function leafStudy( { count = 90, seed = 7, rays = 300 } = {} ) {

	const scene = makeScene( { count, seed, size: 0.4 } );

	const trees = [ 10, 4, 1 ].map( ( target ) => {

		const root = build( scene, { targetLeafSize: target } ), wide = collapse( root ), rand = random( 5 );
		let triangles = 0, nodes = 0;

		for ( let i = 0; i < rays; i ++ ) {

			const origin = [ rand() * 16, rand() * 9 ], angle = rand() * Math.PI * 2;
			const result = traceWide( wide, ray( origin, [ Math.cos( angle ), Math.sin( angle ) ] ) );

			triangles += result.triangles;
			nodes += result.nodes;

		}

		return { target, leaves: nodesOf( root ).filter( isLeaf ), wideNodes: nodesOf( wide, wideChildren ).length, triangles: triangles / rays, nodes: nodes / rays };

	} );

	return { scene, trees };

}
