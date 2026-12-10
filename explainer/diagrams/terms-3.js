// The cost of a ray, built term by term with a picture of each. Then the formula leaves for the corner of
// the frame, where the edit keeps it for the rest of the video, and the ideas line up under the terms they attack.

import { C, SAFE, circle, group, line, polygon, rect, text } from '../shared/draw.js';

// [ letter, subscript, plain name in lines, what attacks it ]
const TERMS = [
	[ 'N', 'nodes', [ 'nodes', 'visited' ], [ 'Four-wide nodes', 'Nearest first', 'Object-space closest point' ]],
	[ 'C', 'node', [ 'cost per', 'node' ], [ 'Quantized nodes', 'Branchless test' ]],
	[ 'N', 'tris', [ 'triangles', 'tested' ], [ 'Leaves by the heuristic' ]],
	[ 'C', 'tri', [ 'cost per', 'triangle' ], [ 'Inline triangles', 'One-condition test' ]],
	[ 'C', 'bookkeeping', [ 'bookkeeping' ], [ 'One-word stack', 'Deferred results' ]],
];

const JOIN = [ '≈', '·', '+', '·', '+' ]; // what stands before each term

// A symbol set as in the cost of a ray at the top right: an italic letter and a subscript.
const symbol = ( x, y, letter, sub, size, { fill = C.ink, anchor = 'start', ...opts } = {} ) => text( x, y, [], { size, anchor, ...opts } ).replace( '</text>', `<tspan fill="${ fill }" font-family="Georgia, serif" font-style="italic">${ letter }</tspan><tspan fill="${ fill }" dy="${ size * 0.2 }" font-size="${ size * 0.42 }">${ sub }</tspan></text>` );
const symbolWidth = ( letter, sub, size ) => size * 0.74 + sub.length * size * 0.42 * 0.56;

// The picture of a term, around ( x, y ), about 200 by 130.
const PICTURES = [

	// a tree, and the nodes on the way of one ray through it
	( x, y ) => {

		const at = [[ 0, - 52 ], [ - 56, 0 ], [ 56, 0 ], [ - 84, 52 ], [ - 28, 52 ], [ 28, 52 ], [ 84, 52 ]], way = [ 0, 2, 5 ];

		return [
			at.slice( 1 ).map( ( [ dx, dy ], i ) => line( x + at[ ( i + 1 - 1 ) >> 1 ][ 0 ], y + at[ ( i + 1 - 1 ) >> 1 ][ 1 ], x + dx, y + dy, { stroke: way.includes( i + 1 ) ? C.sun : C.faint, sw: 3 } ) ),
			at.map( ( [ dx, dy ], i ) => rect( x + dx - 20, y + dy - 12, 40, 24, { fill: way.includes( i ) ? C.sun : C.panel, stroke: way.includes( i ) ? C.sun : C.dim, sw: 3, rx: 5 } ) ),
		];

	},

	// one box and the ray that is tested against it
	( x, y ) => [
		rect( x - 52, y - 40, 104, 80, { fill: C.sun, 'fill-opacity': 0.15, stroke: C.sun, sw: 4, rx: 4 } ),
		line( x - 96, y + 50, x + 96, y - 46, { stroke: C.bounce, sw: 4 } ),
		circle( x - 52, y + 28, 7, { fill: C.bounce } ), circle( x + 52, y - 24, 7, { fill: C.bounce } ),
	],

	// the triangles of a leaf and the ray that is tested against each
	( x, y ) => [
		[[ - 70, - 6 ], [ - 22, 22 ], [ 28, - 14 ], [ 74, 16 ]].map( ( [ dx, dy ], i ) => polygon( [[ x + dx - 22, y + dy + 20 ], [ x + dx + 22, y + dy + 14 ], [ x + dx + ( i % 2 ? - 6 : 6 ), y + dy - 24 ]], { fill: C.sun, 'fill-opacity': 0.2, stroke: C.sun, sw: 3, 'stroke-linejoin': 'round' } ) ),
		line( x - 100, y + 44, x + 100, y - 40, { stroke: C.bounce, sw: 4 } ),
	],

	// one triangle and where the ray meets it
	( x, y ) => [
		polygon( [[ x - 56, y + 44 ], [ x + 60, y + 30 ], [ x + 6, y - 50 ]], { fill: C.sun, 'fill-opacity': 0.2, stroke: C.sun, sw: 4, 'stroke-linejoin': 'round' } ),
		line( x - 96, y + 40, x + 4, y + 2, { stroke: C.bounce, sw: 4 } ),
		circle( x + 4, y + 2, 8, { fill: C.bounce } ),
	],

	// the stack and the hit that the loop carries
	( x, y ) => [
		[ 0, 1, 2, 3 ].map( ( i ) => rect( x - 80, y + 26 - i * 26, 76, 20, { fill: i === 3 ? C.sun : C.panel, stroke: i === 3 ? C.sun : C.dim, sw: 3, rx: 4 } ) ),
		rect( x + 16, y - 52, 68, 98, { fill: C.panel, stroke: C.dim, sw: 3, rx: 6 } ),
		[ 0, 1, 2, 3 ].map( ( i ) => line( x + 30, y - 32 + i * 20, x + ( i === 3 ? 56 : 70 ), y - 32 + i * 20, { stroke: i === 0 ? C.sun : C.dim, sw: 3 } ) ),
	],

];

export default function ( d ) {

	const { tl } = d;

	// the formula, across the frame

	const size = 98, pad = 30, baseline = 400;
	const joinWidth = ( mark ) => mark === '·' ? 26 : 62;
	const total = symbolWidth( 'T', 'ray', size ) + TERMS.reduce( ( sum, [ letter, sub ], i ) => sum + pad * 2 + joinWidth( JOIN[ i ] ) + symbolWidth( letter, sub, size ), 0 );

	let x = SAFE.cx - total / 2;

	const parts = [ group( 'lead', symbol( x, baseline, 'T', 'ray', size ) ) ], centers = [];

	x += symbolWidth( 'T', 'ray', size );

	TERMS.forEach( ( [ letter, sub ], i ) => {

		const w = symbolWidth( letter, sub, size ), jw = joinWidth( JOIN[ i ] );

		parts.push( group( `term${ i }`, [
			text( x + pad + jw / 2, baseline, [[ JOIN[ i ], C.dim ]], { size: size * 0.8, anchor: 'middle' } ),
			symbol( x + pad * 2 + jw, baseline, letter, sub, size ),
		] ) );

		centers.push( x + pad * 2 + jw + w / 2 );
		x += pad * 2 + jw + w;

	} );

	// the edit shows the same formula at the top right from here on: this one goes to meet it
	const chip = { x: 1537, y: 98, w: 552 };

	// under each term its picture and its name, which then spread out to make room for the ideas

	const colW = SAFE.w / TERMS.length, rise = - 110;

	TERMS.forEach( ( [ letter, sub, name, ideas ], i ) => {

		const cx = SAFE.x + colW * ( i + 0.5 );

		d.add( group( `col${ i }`, [
			PICTURES[ i ]( cx, 580 ),
			name.map( ( part, j ) => text( cx, 700 + j * 40, part, { size: 32, weight: 700, anchor: 'middle' } ) ),
		] ) );

		d.add( group( `ideas${ i }`, [
			symbol( cx, 348, letter, sub, 60, { anchor: 'middle', fill: C.sun, cls: 'sym' } ),
			line( cx - colW / 2 + 40, 778 + rise, cx + colW / 2 - 40, 778 + rise, { stroke: C.edge, sw: 2, cls: 'rule' } ),
			ideas.map( ( idea, j ) => text( cx, 830 + rise + j * 48, [[ idea, C.good ]], { size: 27, anchor: 'middle', cls: 'idea' } ) ),
		] ) );

		// a column starts under its term
		tl.set( `#col${ i }`, { x: centers[ i ] - cx }, 0 );

	} );

	d.add( group( 'formula', parts ) );

	tl.show( '#lead', 0.2, { x: - 24 } );

	[ 'how many nodes', 'times what each visit', 'plus how many triangles', 'times what each test', 'plus bookkeeping' ].forEach( ( phrase, i ) => {

		const at = d.cue( phrase, i === 0 ? 0.1 : 0 );

		tl.show( `#term${ i }`, at, { duration: 0.35, y: 20 } );
		tl.fromTo( `#col${ i }`, { opacity: 0 }, { opacity: 1, duration: 0.4, ease: 'power2.out' }, at + 0.2 );

	} );

	const every = d.cue( 'Every idea in this video' );

	tl.to( '#formula', { x: chip.x - SAFE.cx, y: chip.y - ( baseline - size * 0.3 ), scale: chip.w / total, transformOrigin: '50% 50%', duration: 0.7, ease: 'power2.inOut' }, every - 0.1 );
	tl.to( '#formula', { opacity: 0, duration: 0.25, ease: 'power1.in' }, every + 0.4 );

	TERMS.forEach( ( _, i ) => tl.to( `#col${ i }`, { x: 0, y: rise, duration: 0.7, ease: 'power2.inOut' }, every ) );

	tl.show( '.sym', every + 0.5, { duration: 0.3, stagger: 0.06 } );
	tl.show( '.rule', every + 0.5, { duration: 0.3 } );
	tl.show( '.idea', d.cue( 'attacks one of those terms', - 0.2 ), { duration: 0.3, stagger: 0.07, y: 10 } );

	TERMS.forEach( ( _, i ) => tl.pulse( `#ideas${ i } .sym`, d.cue( 'point at which one' ) + i * 0.16, { amount: 1.25, duration: 0.4 } ) );

}
