// What was done, as one table, and what it is the base for: four pieces of work that are mostly rays.

import { C, SAFE, circle, group, line, panel, path, polygon, rect } from '../shared/draw.js';
import { text } from './_end.js';

const TERMS = { nodes: [ 'nodes visited', C.sun ], node: [ 'cost per node', C.bounce ], tris: [ 'triangles tested', C.violet ], tri: [ 'cost per triangle', C.good ], book: [ 'bookkeeping', C.warn ] };

const IDEAS = [
	[ 'Four-wide nodes', 'nodes', 'Wald 2008, Ylitie 2017' ],
	[ 'Quantized 64-byte node', 'node', 'Ylitie 2017' ],
	[ 'Sorting network, one stack word', 'nodes', null ],
	[ 'Clamped reciprocal', 'node', null ],
	[ 'Leaves by the heuristic', 'tris', null ],
	[ 'Inline triangles', 'tri', null ],
	[ 'One-condition test', 'tri', 'Möller–Trumbore 1997' ],
	[ 'Deferred results', 'book', 'tinybvh' ],
	[ 'Closest point in object space', 'node', 'Embree' ],
];

export default function ( d ) {

	const { tl } = d;

	// 1. the table

	const rowH = 58, top = 296, cols = [ SAFE.x + 28, 880, 1330 ];

	d.add( group( 'table', [
		text( SAFE.x, 222, [ 'Nine ideas, ', [ 'all up as pull requests', C.sun ]], { id: 'head-a', size: 48, weight: 900 } ),
		group( 'titles', [ 'idea', 'what it makes cheaper', 'from' ].map( ( name, i ) => text( cols[ i ], top - 14, name, { size: 24, fill: C.dim, weight: 700 } ) ) ),
		IDEAS.map( ( [ idea, term, from ], i ) => group( null, [
			rect( SAFE.x, top + i * rowH + 4, SAFE.w, rowH - 8, { fill: C.panel, stroke: C.edge, sw: 2, rx: 10 } ),
			text( cols[ 0 ], top + i * rowH + 40, idea, { size: 30, weight: 700 } ),
			circle( cols[ 1 ] + 10, top + i * rowH + 30, 10, { fill: TERMS[ term ][ 1 ] } ),
			text( cols[ 1 ] + 36, top + i * rowH + 40, TERMS[ term ][ 0 ], { size: 28, fill: TERMS[ term ][ 1 ], weight: 700 } ),
			text( cols[ 2 ], top + i * rowH + 40, from ?? '—', { size: 28, fill: from ? C.ink : C.faint } ),
		], { cls: 'row' } ) ),
	] ) );

	// 2. what comes next: four pictures, each with its rays

	const cardW = 408, cardH = 470, cardY = 286, cardX = ( i ) => SAFE.x + i * ( cardW + 32 );
	const beam = ( x1, y1, x2, y2, opts = {} ) => line( x1, y1, x2, y2, { cls: 'ray', stroke: C.bounce, sw: 3.5, ...opts } );

	const pictures = [

		// a lightmap: a grid of texels, and rays from one of them
		( x, y ) => [
			rect( x + 60, y - 110, 110, 70, { fill: '#3a424c', stroke: C.dim, sw: 2.5, rx: 4 } ),
			[ - 70, - 35, 0, 40, 80 ].map( ( dx, i ) => beam( x - 44, y + 68, x - 44 + dx * 1.9, y + 68 - 160 + Math.abs( dx ) * 0.6, i === 4 ? { stroke: C.bounce } : {} ) ),
			Array.from( { length: 8 }, ( _, i ) => rect( x - 176 + i * 44, y + 70, 44, 44, { fill: i === 3 ? C.sun : C.panel, 'fill-opacity': i === 3 ? 0.9 : 1, stroke: C.dim, sw: 2.5 } ) ),
		],

		// surfels: discs on a surface
		( x, y ) => {

			const curve = [[ x - 176, y + 76 ], [ x - 80, y - 60 ], [ x + 70, y + 110 ], [ x + 176, y + 6 ]];
			const at = ( t ) => [ 0, 1 ].map( ( axis ) => ( 1 - t ) ** 3 * curve[ 0 ][ axis ] + 3 * ( 1 - t ) ** 2 * t * curve[ 1 ][ axis ] + 3 * ( 1 - t ) * t * t * curve[ 2 ][ axis ] + t ** 3 * curve[ 3 ][ axis ] );
			const discs = [ 0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92 ].map( ( t ) => ( { at: at( t ), turn: Math.atan2( at( t + 0.02 )[ 1 ] - at( t - 0.02 )[ 1 ], at( t + 0.02 )[ 0 ] - at( t - 0.02 )[ 0 ] ) * 180 / Math.PI } ) );
			const from = [ discs[ 1 ].at, discs[ 5 ].at ];

			return [
				path( `M ${ curve[ 0 ] } C ${ curve[ 1 ] }, ${ curve[ 2 ] }, ${ curve[ 3 ] }`, { stroke: C.dim, sw: 3 } ),
				beam( ...from[ 0 ], x + 20, y - 116 ), beam( ...from[ 0 ], x - 150, y - 100 ), beam( ...from[ 1 ], x + 20, y - 116 ), beam( ...from[ 1 ], x + 170, y - 90 ),
				discs.map( ( disc, i ) => `<ellipse cx="${ disc.at[ 0 ].toFixed( 1 ) }" cy="${ disc.at[ 1 ].toFixed( 1 ) }" rx="22" ry="8" transform="rotate(${ disc.turn.toFixed( 1 ) } ${ disc.at[ 0 ].toFixed( 1 ) } ${ disc.at[ 1 ].toFixed( 1 ) })" fill="${ i === 1 || i === 5 ? C.sun : '#3a424c' }" stroke="${ i === 1 || i === 5 ? C.sun : C.ink }" stroke-width="2.5" />` ),
			];

		},

		// surface cards: flat cards around an object
		( x, y ) => [
			beam( x - 150, y - 10, x - 40, y - 4 ), beam( x - 150, y + 30, x - 44, y + 26 ), beam( x + 10, y - 116, x + 4, y - 50 ), beam( x + 150, y + 10, x + 50, y + 6 ),
			polygon( [[ x - 44, y - 30 ], [ x + 10, y - 52 ], [ x + 52, y - 20 ], [ x + 44, y + 44 ], [ x - 20, y + 56 ]], { fill: '#3a424c', stroke: C.dim, sw: 2.5, 'stroke-linejoin': 'round' } ),
			[[ - 176, - 50, 26, 110 ], [ - 40, - 142, 110, 26 ], [ 150, - 44, 26, 110 ]].map( ( [ dx, dy, w, h ] ) => [
				rect( x + dx, y + dy, w, h, { fill: C.sun, 'fill-opacity': 0.2, stroke: C.sun, sw: 3, rx: 3 } ),
				w > h ? [ 1, 2, 3 ].map( ( i ) => line( x + dx + i * w / 4, y + dy, x + dx + i * w / 4, y + dy + h, { stroke: C.sun, sw: 2 } ) ) : [ 1, 2, 3 ].map( ( i ) => line( x + dx, y + dy + i * h / 4, x + dx + w, y + dy + i * h / 4, { stroke: C.sun, sw: 2 } ) ),
			] ),
		],

		// a path from the eye, and the lights it could have chosen
		( x, y ) => [
			line( x - 176, y + 96, x + 176, y + 96, { stroke: C.dim, sw: 3 } ),
			rect( x + 96, y - 20, 80, 116, { fill: '#3a424c', stroke: C.dim, sw: 2.5, rx: 3 } ),
			[[ - 110, - 120 ], [ 120, - 96 ]].map( ( [ dx, dy ] ) => [ beam( x - 30, y + 96, x + dx, y + dy, { dash: '5 8', sw: 2.5 } ), circle( x + dx, y + dy, 13, { fill: 'none', stroke: C.sun, sw: 3 } ) ] ),
			beam( x - 160, y - 30, x - 30, y + 96 ), beam( x - 30, y + 96, x + 30, y - 124 ),
			circle( x + 30, y - 124, 16, { fill: C.sun } ),
			polygon( [[ x - 176, y - 52 ], [ x - 176, y - 12 ], [ x - 150, y - 32 ]], { fill: C.ink } ),
		],

	];

	const names = [[ 'Lightmap baker', 'for three.js' ], [ 'Surfels', 'global illumination' ], [ 'Surface cards', '' ], [ 'ReSTIR path tracing', 'in the browser' ]];

	d.add( group( 'next', [
		text( SAFE.x, 222, [ 'The base for ', [ 'what comes next', C.sun ]], { id: 'head-b', size: 48, weight: 900 } ),
		names.map( ( [ name, note ], i ) => group( `card-${ i }`, [
			panel( cardX( i ), cardY, cardW, cardH ),
			pictures[ i ]( cardX( i ) + cardW / 2, cardY + 186 ),
			text( cardX( i ) + 32, cardY + cardH - 74, name, { size: 34, weight: 900 } ),
			text( cardX( i ) + 32, cardY + cardH - 36, note, { size: 26, fill: C.dim } ),
			group( null, [
				circle( cardX( i ) + cardW - 64, cardY, 42, { fill: C.bounce, stroke: C.ground, sw: 6 } ),
				text( cardX( i ) + cardW - 64, cardY + 14, '2×', { size: 40, weight: 900, fill: C.ground, anchor: 'middle' } ),
			], { cls: 'twice' } ),
		] ) ),
		group( 'mostly', [
			text( SAFE.cx, 838, [ 'Mostly rays, and ', [ 'rays are twice as fast', C.bounce ]], { size: 44, weight: 900, anchor: 'middle' } ),
		] ),
	] ) );

	const turn = d.cue( 'For me', - 0.3 );

	tl.show( '#head-a', 0.2, { x: - 24 } );
	tl.show( '#titles', 0.4 );
	tl.show( '#table .row', 0.4, { stagger: 0.09, x: - 20, duration: 0.3 } );
	tl.hide( '#table', turn );

	tl.show( '#head-b', turn + 0.4, { x: - 24 } );
	[ 'the three.js lightmap baker', 'surfel-based', 'surface cards', 'and eventually ReSTIR' ].forEach( ( phrase, i ) => tl.show( `#card-${ i }`, d.cue( phrase ), { y: 24 } ) );
	tl.show( '#next .twice', d.cue( 'rays just got' ), { stagger: 0.1, scale: 0.3 } );
	tl.show( '#mostly', d.cue( 'mostly rays' ), { y: 16 } );
	tl.pulse( '#next .ray', d.cue( 'rays just got' ), { amount: 1.06 } );

}
