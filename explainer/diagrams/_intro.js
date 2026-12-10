// The four lighting techniques of the introduction, each drawn in the same room in cross-section.
// The rays are cast against the room, so each ends where it really lands. Shared by why-1 and why-2.

import { build, makeScene, random, triangle } from '../shared/bvh2d.js';
import { C, circle, group, line, path, polygon, rect } from '../shared/draw.js';

export const TECHNIQUES = [
	{ key: 'bake', title: 'Lightmap baking', sub: 'offline' },
	{ key: 'cards', title: 'Surface cards', sub: 'Lumen-style' },
	{ key: 'surfels', title: 'Surfels', sub: 'GIBS-style' },
	{ key: 'paths', title: 'Path tracing', sub: 'ReSTIR' },
];

/**
 * A scene of makeScene moved so that the box around its triangles starts at the origin: drawn in a view
 * of `width` by `height`, it fills it.
 *
 * @param {Object} options - Those of makeScene.
 * @returns {{scene: Array<Object>, width: number, height: number}}
 */
export function fittedScene( options ) {

	const raw = makeScene( options ), { min, max } = build( raw );

	return { scene: raw.map( ( item ) => triangle( item.points.map( ( [ x, y ] ) => [ x - min[ 0 ], y - min[ 1 ] ] ), item.index ) ), width: max[ 0 ] - min[ 0 ], height: max[ 1 ] - min[ 1 ] };

}

const W = 10, H = 3.2;
const BOX = { x0: 6.3, x1: 8.1, h: 1.25 }, BALL = { c: [ 2.7, 0.75 ], r: 0.75 }, LIGHT = { x0: 4.2, x1: 5.8 };

// What a ray can land on: { a, b, n }, with the normal into the room.
const WALLS = [
	{ a: [ 0, 0 ], b: [ W, 0 ], n: [ 0, 1 ] },
	{ a: [ 0, H ], b: [ W, H ], n: [ 0, - 1 ] },
	{ a: [ 0, 0 ], b: [ 0, H ], n: [ 1, 0 ] },
	{ a: [ W, 0 ], b: [ W, H ], n: [ - 1, 0 ] },
	{ a: [ BOX.x0, 0 ], b: [ BOX.x0, BOX.h ], n: [ - 1, 0 ] },
	{ a: [ BOX.x0, BOX.h ], b: [ BOX.x1, BOX.h ], n: [ 0, 1 ] },
	{ a: [ BOX.x1, 0 ], b: [ BOX.x1, BOX.h ], n: [ 1, 0 ] },
];

const unit = ( [ x, y ] ) => [ x / Math.hypot( x, y ), y / Math.hypot( x, y ) ];
const turn = ( [ x, y ], angle ) => [ x * Math.cos( angle ) - y * Math.sin( angle ), x * Math.sin( angle ) + y * Math.cos( angle ) ];

// The first thing a ray from `o` along `d` lands on: { t, p, n, light }.
export function cast( o, d ) {

	d = unit( d );
	let best = { t: Infinity };

	for ( const { a, b, n } of WALLS ) {

		const ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], det = ex * d[ 1 ] - ey * d[ 0 ];

		if ( Math.abs( det ) < 1e-9 ) continue;

		const ox = a[ 0 ] - o[ 0 ], oy = a[ 1 ] - o[ 1 ];
		const t = ( ex * oy - ey * ox ) / det, s = ( d[ 0 ] * oy - d[ 1 ] * ox ) / det;

		if ( t > 1e-4 && s >= 0 && s <= 1 && t < best.t ) best = { t, n };

	}

	const cx = o[ 0 ] - BALL.c[ 0 ], cy = o[ 1 ] - BALL.c[ 1 ], half = cx * d[ 0 ] + cy * d[ 1 ], disc = half * half - ( cx * cx + cy * cy - BALL.r * BALL.r );

	if ( disc > 0 && - half - Math.sqrt( disc ) > 1e-4 && - half - Math.sqrt( disc ) < best.t ) {

		const t = - half - Math.sqrt( disc );
		best = { t, n: unit( [ cx + d[ 0 ] * t, cy + d[ 1 ] * t ] ) };

	}

	const p = [ o[ 0 ] + d[ 0 ] * best.t, o[ 1 ] + d[ 1 ] * best.t ];

	return { ...best, p, light: p[ 1 ] > H - 1e-3 && p[ 0 ] >= LIGHT.x0 && p[ 0 ] <= LIGHT.x1 };

}

/**
 * One technique in the room, drawn into a rectangle of the frame.
 *
 * @param {string} key - bake, cards, surfels or paths.
 * @param {{x: number, y: number, w: number, h: number}} frame
 * @param {Object} [options]
 * @param {number} [options.k=1] - The weight of the strokes: less for a small drawing.
 * @param {boolean} [options.animate=true] - Rays are made to be drawn by Timeline.draw.
 * @returns {{room: string, light: string, things: string, marks: string, rays: string, ends: string, shadows: string}} SVG, to be drawn in this order. Rays have the class `ray`, what they land on `dot`, the things that cast them `mark`, shadow rays `shadow`. Of the path, the ray of the camera is also `first`, those of its neighbours `near` and the bounces `bounce`.
 */
export function technique( key, { x, y, w, h }, { k = 1, animate = true } = {} ) {

	const s = Math.min( w / W, h / H ), left = x + ( w - W * s ) / 2, top = y + ( h - H * s ) / 2;
	const pt = ( [ px, py ] ) => [ left + px * s, top + ( H - py ) * s ];
	const seg = ( a, b, opts ) => line( ...pt( a ), ...pt( b ), opts );
	const rand = random( 5 );

	const room = rect( left, top, W * s, H * s, { fill: '#12161b', stroke: C.faint, sw: 3 * k } );

	const things = [
		rect( ...pt( [ BOX.x0, BOX.h ] ), ( BOX.x1 - BOX.x0 ) * s, BOX.h * s, { fill: '#1f262e', stroke: C.faint, sw: 3 * k } ),
		circle( ...pt( BALL.c ), BALL.r * s, { fill: '#1f262e', stroke: C.faint, sw: 3 * k } ),
	].join( '' );

	const light = [
		polygon( [ pt( [ LIGHT.x0, H ] ), pt( [ LIGHT.x1, H ] ), pt( [ LIGHT.x1 + 1.6, 0 ] ), pt( [ LIGHT.x0 - 1.6, 0 ] ) ], { fill: C.ink, opacity: 0.045 } ),
		rect( pt( [ LIGHT.x0, H ] )[ 0 ], top - 5 * k, ( LIGHT.x1 - LIGHT.x0 ) * s, 10 * k, { fill: C.ink, rx: 3 } ),
	].join( '' );

	const marks = [], rays = [], ends = [], shadows = [];

	const shoot = ( o, d, { stroke = C.bounce, sw = 2.5, opacity = 0.85, dot = true, cls = 'ray' } = {} ) => {

		const hit = cast( o, d );

		rays.push( seg( o, hit.p, { stroke: hit.light ? C.sun : stroke, sw: sw * k, opacity: hit.light ? 1 : opacity, cls, draw: animate } ) );
		if ( dot ) ends.push( circle( ...pt( hit.p ), 4.5 * k, { fill: hit.light ? C.sun : stroke, opacity: Math.min( 1, opacity + 0.15 ), cls: cls.replace( 'ray', 'dot' ) } ) );

		return hit;

	};

	// a tangent of a surface from its normal, and a patch lying on it
	const along = ( n ) => [ n[ 1 ], - n[ 0 ] ];
	const patch = ( p, n, half, thick, opts ) => {

		const t = along( n ), a = [ p[ 0 ] - t[ 0 ] * half, p[ 1 ] - t[ 1 ] * half ], b = [ p[ 0 ] + t[ 0 ] * half, p[ 1 ] + t[ 1 ] * half ];
		return polygon( [ a, b, [ b[ 0 ] + n[ 0 ] * thick, b[ 1 ] + n[ 1 ] * thick ], [ a[ 0 ] + n[ 0 ] * thick, a[ 1 ] + n[ 1 ] * thick ]].map( pt ), { fill: C.sun, stroke: C.sun, sw: 2 * k, 'stroke-linejoin': 'round', cls: 'mark', ...opts } );

	};

	if ( key === 'bake' ) {

		// the texels of the lightmap along the floor and the walls, and all the rays of one of them

		const ticks = [];

		for ( let i = 1; i < W * 2; i ++ ) if ( ( i / 2 < BALL.c[ 0 ] - 0.7 || i / 2 > BALL.c[ 0 ] + 0.7 ) && ( i / 2 < BOX.x0 || i / 2 > BOX.x1 ) ) ticks.push( seg( [ i / 2, 0 ], [ i / 2, 0.13 ], { stroke: C.dim, sw: 2 * k } ) );
		for ( let i = 1; i < H * 2; i ++ ) ticks.push( seg( [ 0, i / 2 ], [ 0.13, i / 2 ], { stroke: C.dim, sw: 2 * k } ), seg( [ W, i / 2 ], [ W - 0.13, i / 2 ], { stroke: C.dim, sw: 2 * k } ) );

		marks.push( group( null, ticks, { cls: 'mark' } ), patch( [ 4.75, 0 ], [ 0, 1 ], 0.25, 0.13 ) );

		for ( let i = 0; i < 19; i ++ ) shoot( [ 4.75, 0.13 ], turn( [ 1, 0 ], ( 7 + 166 * i / 18 ) * Math.PI / 180 ), { sw: 2.2, opacity: 0.7 } );

	}

	if ( key === 'cards' ) {

		// cards laid on the surfaces, and a ray from each of their texels

		const cards = [
			{ a: [ 0, 0.45 ], b: [ 0, 2.75 ], n: [ 1, 0 ], texels: 5 },
			{ a: [ 3.9, 0 ], b: [ 5.9, 0 ], n: [ 0, 1 ], texels: 4 },
			{ a: [ BOX.x0, 0.1 ], b: [ BOX.x0, BOX.h - 0.05 ], n: [ - 1, 0 ], texels: 3 },
			{ a: [ BOX.x0 + 0.05, BOX.h ], b: [ BOX.x1 - 0.05, BOX.h ], n: [ 0, 1 ], texels: 4 },
			{ a: [ W, 0.6 ], b: [ W, 2.6 ], n: [ - 1, 0 ], texels: 4 },
		];

		for ( const { a, b, n, texels } of cards ) {

			const lift = ( p, by ) => [ p[ 0 ] + n[ 0 ] * by, p[ 1 ] + n[ 1 ] * by ];
			const cuts = [];

			for ( let i = 1; i < texels; i ++ ) {

				const p = [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * i / texels, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * i / texels ];
				cuts.push( seg( lift( p, 0.04 ), lift( p, 0.2 ), { stroke: C.sun, sw: 2 * k } ) );

			}

			marks.push( group( null, [ polygon( [ lift( a, 0.04 ), lift( b, 0.04 ), lift( b, 0.2 ), lift( a, 0.2 ) ].map( pt ), { fill: C.sun, 'fill-opacity': 0.22, stroke: C.sun, sw: 2.5 * k, 'stroke-linejoin': 'round' } ), cuts ], { cls: 'mark' } ) );

			for ( let i = 0; i < texels; i ++ ) {

				const p = [ a[ 0 ] + ( b[ 0 ] - a[ 0 ] ) * ( i + 0.5 ) / texels, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * ( i + 0.5 ) / texels ];
				shoot( lift( p, 0.2 ), turn( n, ( rand() - 0.5 ) * 2.1 ), { sw: 2.2, opacity: 0.75 } );

			}

		}

	}

	if ( key === 'surfels' ) {

		// discs scattered over every surface, seen from the side, and a ray from each

		const on = ( angle ) => ( { p: [ BALL.c[ 0 ] + Math.cos( angle ) * BALL.r, BALL.c[ 1 ] + Math.sin( angle ) * BALL.r ], n: [ Math.cos( angle ), Math.sin( angle ) ] } );
		const discs = [
			...[ 0.7, 4.1, 5.3, 9.1 ].map( ( px ) => ( { p: [ px, 0 ], n: [ 0, 1 ] } ) ),
			...[ 1.0, 2.3 ].map( ( py ) => ( { p: [ 0, py ], n: [ 1, 0 ] } ) ),
			...[ 0.9, 2.2 ].map( ( py ) => ( { p: [ W, py ], n: [ - 1, 0 ] } ) ),
			...[ 1.6, 3.2, 7.0, 8.6 ].map( ( px ) => ( { p: [ px, H ], n: [ 0, - 1 ] } ) ),
			...[ 6.75, 7.65 ].map( ( px ) => ( { p: [ px, BOX.h ], n: [ 0, 1 ] } ) ),
			{ p: [ BOX.x0, 0.65 ], n: [ - 1, 0 ] }, { p: [ BOX.x1, 0.65 ], n: [ 1, 0 ] },
			on( 0.6 ), on( 1.55 ), on( 2.5 ),
		];

		for ( const { p, n } of discs ) {

			marks.push( patch( p, n, 0.24, 0.09 ) );
			shoot( [ p[ 0 ] + n[ 0 ] * 0.09, p[ 1 ] + n[ 1 ] * 0.09 ], turn( n, ( rand() - 0.5 ) * 2 ), { sw: 2.2, opacity: 0.75 } );

		}

	}

	if ( key === 'paths' ) {

		// a camera, the path of one of its pixels, and from each bounce a ray to the light: it gets there or it does not

		const eye = [ 0.75, 2.55 ], aim = unit( [ 6.4, - 1.3 ] ), side = along( aim );
		const at = ( forward, across ) => [ eye[ 0 ] + aim[ 0 ] * forward + side[ 0 ] * across, eye[ 1 ] + aim[ 1 ] * forward + side[ 1 ] * across ];

		marks.push( group( null, [
			polygon( [ at( 0, 0 ), at( 0.55, 0.3 ), at( 0.55, - 0.3 ) ].map( pt ), { fill: C.ink, 'fill-opacity': 0.25, stroke: C.ink, sw: 2.5 * k, 'stroke-linejoin': 'round' } ),
			polygon( [ at( - 0.5, 0.26 ), at( 0, 0.26 ), at( 0, - 0.26 ), at( - 0.5, - 0.26 ) ].map( pt ), { fill: C.ink, stroke: C.ink, sw: 2.5 * k, 'stroke-linejoin': 'round' } ),
		], { cls: 'mark' } ) );

		const targets = [[ 7.2, BOX.h ], [ W, 2.15 ], [ 9.05, 0 ]], lamp = [ ( LIGHT.x0 + LIGHT.x1 ) / 2, H ];
		let from = at( 0.55, 0 );

		// the pixels next to it, whose samples it shares
		for ( const angle of [ - 0.2, - 0.1, 0.09, 0.17 ] ) shoot( from, turn( [ targets[ 0 ][ 0 ] - from[ 0 ], targets[ 0 ][ 1 ] - from[ 1 ] ], angle ), { sw: 2, opacity: 0.4, cls: 'ray near' } );

		for ( const [ i, target ] of targets.entries() ) {

			const hit = shoot( from, [ target[ 0 ] - from[ 0 ], target[ 1 ] - from[ 1 ] ], { sw: 4, opacity: 1, dot: false, cls: i === 0 ? 'ray first' : 'ray bounce' } );
			const start = [ hit.p[ 0 ] + hit.n[ 0 ] * 0.02, hit.p[ 1 ] + hit.n[ 1 ] * 0.02 ];
			const shadow = cast( start, [ lamp[ 0 ] - start[ 0 ], lamp[ 1 ] - start[ 1 ] ] );

			ends.push( circle( ...pt( hit.p ), 7 * k, { fill: C.bounce, cls: i === 0 ? 'dot first' : 'dot bounce' } ) );

			// a shadow ray that is blocked ends in a cross
			const [ ex, ey ] = pt( shadow.p ), arm = 9 * k;

			shadows.push( group( null, [
				seg( start, shadow.p, { stroke: shadow.light ? C.sun : C.warn, sw: 3 * k, dash: `${ 10 * k } ${ 8 * k }` } ),
				shadow.light ? circle( ex, ey, 6 * k, { fill: C.sun } ) : path( `M ${ ex - arm } ${ ey - arm } L ${ ex + arm } ${ ey + arm } M ${ ex - arm } ${ ey + arm } L ${ ex + arm } ${ ey - arm }`, { stroke: C.warn, sw: 4 * k } ),
			], { cls: 'shadow' } ) );

			from = start;

		}

	}

	return { room, light, things, marks: marks.join( '' ), rays: rays.join( '' ), ends: ends.join( '' ), shadows: shadows.join( '' ) };

}

// The check: rays stay in the room, and the shadow rays of the path are one of each kind.
if ( process.argv[ 1 ]?.endsWith( '_intro.js' ) ) {

	const rand = random( 2 );

	for ( let i = 0; i < 2000; i ++ ) {

		const hit = cast( [ 0.1 + rand() * 0.5, 1.6 + rand() * 1.5 ], turn( [ 1, 0 ], rand() * Math.PI * 2 ) );
		if ( ! ( hit.t < 20 && hit.p[ 0 ] > - 1e-6 && hit.p[ 0 ] < W + 1e-6 && hit.p[ 1 ] > - 1e-6 && hit.p[ 1 ] < H + 1e-6 ) ) throw new Error( 'a ray left the room' );

	}

	const shadows = technique( 'paths', { x: 0, y: 0, w: 1000, h: 320 } ).shadows;
	if ( ! shadows.includes( C.sun ) || ! shadows.includes( C.warn ) ) throw new Error( 'the path should have a shadow ray that reaches the light and one that is blocked' );

	console.log( 'ok' );

}
