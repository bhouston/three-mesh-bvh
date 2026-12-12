// Shared by the diagrams of the end of the video (closest point, the graveyard, the results):
// one transformed instance of a small mesh with the boxes of its four children, and a few marks.

import { build, collapse, makeScene } from '../shared/bvh2d.js';
import { C, group, path, polygon, rect, text as plainText } from '../shared/draw.js';

// The style sheet of the edit sets the fill of every text of a diagram, which beats the attribute that
// draw.js writes: the fill is repeated here as a style, which beats the sheet.
export const text = ( x, y, content, opts = {} ) => plainText( x, y, content, { ...opts, style: `fill: ${ opts.fill ?? C.ink }` } );

/**
 * An instance of a small mesh: a rotation by `angle` and a scale of `sx` by `sy` frame pixels per local unit,
 * around ( cx, cy ) of the frame. With `shear`, local y leans into x.
 *
 * @returns {Object} `tris` and `kids` (the boxes of the four children of its root) in local space, `world` and
 * `local` between the two spaces, `corners` of a local box in the frame, and `aabb` of those corners.
 */
export function makeInstance( { cx, cy, angle = 0, sx = 60, sy = sx, shear = 0, seed = 7, count = 14, width = 6, height = 5 } = {} ) {

	const tris = makeScene( { seed, count, width, height, size: 0.42 } );
	const root = collapse( build( tris, { targetLeafSize: 2 } ) );
	const kids = root.children.map( ( { min, max } ) => ( { min, max } ) );
	const cos = Math.cos( angle ), sin = Math.sin( angle );
	const mid = [ ( root.min[ 0 ] + root.max[ 0 ] ) / 2, ( root.min[ 1 ] + root.max[ 1 ] ) / 2 ];

	// the frame has y down, the mesh y up
	const world = ( [ px, py ] ) => {

		const ay = ( py - mid[ 1 ] ) * sy, ax = ( px - mid[ 0 ] ) * sx + shear * ay;
		return [ cx + ax * cos - ay * sin, cy - ax * sin - ay * cos ];

	};

	const local = ( [ wx, wy ] ) => {

		const dx = wx - cx, dy = cy - wy, ax = dx * cos + dy * sin, ay = - dx * sin + dy * cos;
		return [ ( ax - shear * ay ) / sx + mid[ 0 ], ay / sy + mid[ 1 ] ];

	};

	const corners = ( { min, max } ) => [[ min[ 0 ], min[ 1 ] ], [ max[ 0 ], min[ 1 ] ], [ max[ 0 ], max[ 1 ] ], [ min[ 0 ], max[ 1 ] ]].map( world );

	const aabb = ( box ) => {

		const points = corners( box ), xs = points.map( ( p ) => p[ 0 ] ), ys = points.map( ( p ) => p[ 1 ] );
		return { x: Math.min( ...xs ), y: Math.min( ...ys ), w: Math.max( ...xs ) - Math.min( ...xs ), h: Math.max( ...ys ) - Math.min( ...ys ) };

	};

	return { tris, kids, root, mid, world, local, corners, aabb, sx, sy, angle };

}

// The nearest point of a convex polygon (or a triangle) to `q`, and its distance: 0 inside it.
export function nearestOnPolygon( q, points ) {

	let best = { d: Infinity, point: q }, inside = true, sign = 0;

	points.forEach( ( a, i ) => {

		const b = points[ ( i + 1 ) % points.length ], ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ];
		const t = Math.max( 0, Math.min( 1, ( ( q[ 0 ] - a[ 0 ] ) * ex + ( q[ 1 ] - a[ 1 ] ) * ey ) / ( ex * ex + ey * ey ) ) );
		const point = [ a[ 0 ] + ex * t, a[ 1 ] + ey * t ], d = Math.hypot( q[ 0 ] - point[ 0 ], q[ 1 ] - point[ 1 ] );
		const side = Math.sign( ex * ( q[ 1 ] - a[ 1 ] ) - ey * ( q[ 0 ] - a[ 0 ] ) );

		if ( d < best.d ) best = { d, point };
		if ( sign === 0 ) sign = side;
		else if ( side !== 0 && side !== sign ) inside = false;

	} );

	return inside ? { d: 0, point: q } : best;

}

export const boxCorners = ( { x, y, w, h } ) => [[ x, y ], [ x + w, y ], [ x + w, y + h ], [ x, y + h ]];

// A tick, about `size` wide, with its corner at ( x, y ).
export const check = ( x, y, size = 24, opts = {} ) => path( `M ${ x - size * 0.5 } ${ y - size * 0.1 } L ${ x - size * 0.12 } ${ y + size * 0.3 } L ${ x + size * 0.5 } ${ y - size * 0.4 }`, { stroke: C.good, sw: size * 0.2, ...opts } );

// A cross of the same size.
export const cross = ( x, y, size = 24, opts = {} ) => path( `M ${ x - size * 0.4 } ${ y - size * 0.4 } L ${ x + size * 0.4 } ${ y + size * 0.4 } M ${ x + size * 0.4 } ${ y - size * 0.4 } L ${ x - size * 0.4 } ${ y + size * 0.4 }`, { stroke: C.warn, sw: size * 0.2, ...opts } );

// A rounded label with a tinted ground, its text centred. `w` is its width.
export function chip( x, y, w, h, content, { id, color = C.ink, size = 30, weight = 700, fillOpacity = 0.14, cls } = {} ) {

	return group( id, [
		rect( x, y, w, h, { fill: color, 'fill-opacity': fillOpacity, stroke: color, sw: 2.5, rx: h / 2 > 28 ? 16 : h / 2 } ),
		text( x + w / 2, y + h / 2 + size * 0.36, content, { size, weight, anchor: 'middle', fill: C.ink } ),
	], { cls } );

}

// The triangles of an instance in the frame.
export const meshOf = ( instance, opts = {} ) => instance.tris.map( ( item ) => polygon( item.points.map( instance.world ), { fill: '#3a424c', stroke: C.dim, sw: 1.5, 'stroke-linejoin': 'round', ...opts } ) );

/**
 * A line of mathematics with subscripts and superscripts, which the renderer sets: nothing is measured here.
 * A part is a string or { t, sub, sup, fill, italic, weight }: `sub` and `sup` are set smaller, below and above.
 */
export function formula( x, y, parts, { id, size = 56, fill = C.ink, anchor = 'start', weight = 400, cls } = {} ) {

	let offset = 0;

	const span = ( content, to, scale, { fill: own, italic, weight: heavy } = {} ) => {

		const dy = to - offset;
		offset = to;
		return `<tspan dy="${ + dy.toFixed( 1 ) }" font-size="${ + ( size * scale ).toFixed( 1 ) }"${ own ? ` style="fill: ${ own }"` : '' }${ italic ? ' font-style="italic"' : '' }${ heavy ? ` font-weight="${ heavy }"` : '' }>${ content }</tspan>`;

	};

	const inner = parts.map( ( part ) => {

		if ( typeof part === 'string' ) return span( part, 0, 1 );
		return span( part.t ?? '', 0, 1, part ) + ( part.sub !== undefined ? span( part.sub, size * 0.2, 0.58, { ...part, italic: false } ) : '' ) + ( part.sup !== undefined ? span( part.sup, - size * 0.4, 0.58, { ...part, italic: false } ) : '' );

	} ).join( '' );

	return `<text${ id ? ` id="${ id }"` : '' }${ cls ? ` class="${ cls }"` : '' } x="${ x }" y="${ y }" font-size="${ size }" font-weight="${ weight }" text-anchor="${ anchor }" xml:space="preserve" style="fill: ${ fill }">${ inner }</text>`;

}
