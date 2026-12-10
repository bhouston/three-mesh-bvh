// What these diagrams share: a text that keeps its color, how a wide tree is walked and how its node is drawn.

import { C, group, rect, text as plain } from '../shared/draw.js';

// `text` of draw.js with a `fill` that shows: the stylesheet sets the fill of every text of a diagram,
// which overrides the attribute, so the color is given as a style here.
export const text = ( x, y, content, { fill, ...opts } = {} ) => plain( x, y, content, { ...opts, fill, ...( fill === undefined ? {} : { style: `fill: ${ fill }` } ) } );

// The children of a wide node as a tree is drawn: wide nodes, and leaves as the slots that hold them.
export const wideKids = ( node ) => node.children ? node.children.map( ( child ) => child.node ?? child ) : [];

// Where slot `i` of a node record of width `w` centered on `x` has its middle.
export const slotX = ( x, i, w = 60 ) => x - w / 2 + ( i + 0.5 ) * w / 4;

// A wide node as a small record of four slots centered on ( x, y ): a used slot has the color of its child.
export function record( x, y, used, { id, w = 60, h = 28, stroke = C.ink, cls } = {} ) {

	return group( id, [
		rect( x - w / 2, y - h / 2, w, h, { fill: C.panel, rx: 5 } ),
		[ 0, 1, 2, 3 ].map( ( i ) => i < used ? rect( slotX( x, i, w ) - w / 8 + 1.5, y - h / 2 + 1.5, w / 4 - 3, h - 3, { fill: C.kids[ i ], 'fill-opacity': 0.75, rx: 3 } ) : '' ),
		rect( x - w / 2, y - h / 2, w, h, { stroke, sw: 2.5, rx: 5 } ),
	], { cls } );

}
