// The graveyard: one stone for each experiment that did not make it. The stones stand in the same place in
// all eight segments, the stone of the segment is lit, and above them is the idea and what came of it.

import { C, SAFE, arrow, circle, group, line, panel, path, polygon, rect, strip } from '../shared/draw.js';
import { check, chip, cross, text } from './_end.js';

const STONES = [
	{ id: 'grave-order', name: [ 'Distance', 'ordering' ], title: 'Distance ordering on the binary tree' },
	{ id: 'grave-prune', name: [ 'Stack', 'pruning' ], title: 'Pruning the stack by distance' },
	{ id: 'grave-eager', name: [ 'Eager', 'leaves' ], title: 'Testing leaves eagerly' },
	{ id: 'grave-eight', name: [ 'Eight-wide', 'nodes' ], title: 'Eight-wide nodes' },
	{ id: 'grave-splits', name: [ 'Spatial', 'splits' ], title: 'Spatial splits' },
	{ id: 'grave-tricks', name: [ 'Leaf', 'tricks' ], title: 'Closest-point leaf tricks' },
];

const GROUND = 880, STONE_W = 236, STONE_H = 172, PITCH = SAFE.w / STONES.length, DIM = 0.3;
const RX = 1236; // the left of the column of results
const stoneX = ( i ) => SAFE.x + i * PITCH + ( PITCH - STONE_W ) / 2;
const stonePath = ( i ) => `M ${ stoneX( i ) } ${ GROUND } L ${ stoneX( i ) } ${ GROUND - STONE_H + 56 } A ${ STONE_W / 2 } 56 0 0 1 ${ stoneX( i ) + STONE_W } ${ GROUND - STONE_H + 56 } L ${ stoneX( i ) + STONE_W } ${ GROUND } Z`;

// A result, in round words: a heavy line and a note under it.
const verdict = ( id, y, big, small, fill = C.warn ) => group( id, [
	rect( RX, y - 34, 6, small ? 76 : 40, { fill, rx: 3 } ),
	text( RX + 28, y, big, { size: 38, weight: 900, fill } ),
	small ? text( RX + 28, y + 36, small, { size: 26, fill: C.dim } ) : '',
] );

function stones( d, now ) {

	const { tl } = d, parkedFrom = STONES.findIndex( ( stone ) => stone.id === 'grave-splits' );

	const parkedMark = ( i ) => group( 'parked-mark', [
		path( stonePath( i ), { fill: C.sun, 'fill-opacity': 0.14, stroke: C.sun, sw: 3.5 } ),
		rect( stoneX( i ) + STONE_W / 2 - 22, GROUND - STONE_H + 20, 44, 44, { fill: C.sun, rx: 8 } ),
		text( stoneX( i ) + STONE_W / 2, GROUND - STONE_H + 54, 'P', { size: 34, weight: 900, fill: C.ground, anchor: 'middle' } ),
	] );

	const deadMark = ( i, id ) => path( `M ${ stoneX( i ) + STONE_W / 2 } ${ GROUND - STONE_H + 20 } v 46 m -15 -31 h 30`, { id, stroke: C.dim, sw: 5 } );

	d.add( `<defs><clipPath id="above"><rect x="0" y="0" width="1920" height="${ GROUND }" /></clipPath></defs>` );
	d.add( group( 'yard', STONES.map( ( stone, i ) => group( `stone-${ i }`, [
		path( stonePath( i ), { fill: '#1b2026', stroke: C.faint, sw: 3 } ),
		i === parkedFrom
			? [ now <= parkedFrom ? deadMark( i, 'dead-mark' ) : '', now >= parkedFrom ? parkedMark( i ) : '' ]
			: deadMark( i ),
		stone.name.map( ( part, j ) => text( stoneX( i ) + STONE_W / 2, GROUND - 72 + j * 32, part, { size: 27, weight: 700, anchor: 'middle' } ) ),
		path( stonePath( i ), { id: `lit-${ i }`, stroke: C.ink, sw: 4.5, opacity: 0 } ),
	], { cls: 'stone' } ) ), { 'clip-path': 'url(#above)' } ) );
	d.add( line( SAFE.x - 40, GROUND, SAFE.right + 40, GROUND, { stroke: C.faint, sw: 3 } ) );

	// each segment starts as the one before it ended, and the light moves to its own stone

	const lit = ( at ) => STONES.map( ( stone, i ) => at < 0 || at >= STONES.length || at === i ? 1 : DIM );
	const ring = ( at ) => STONES.map( ( stone, i ) => at === i ? 1 : 0 );

	if ( now < 0 ) {

		tl.fromTo( '#yard .stone', { y: STONE_H + 20 }, { y: 0, duration: 0.9, stagger: 0.12, ease: 'power2.out' }, d.cue( 'Here are the ones' ) );
		return;

	}

	STONES.forEach( ( stone, i ) => {

		tl.set( `#stone-${ i }`, { opacity: lit( now - 1 )[ i ] }, 0 );
		tl.set( `#lit-${ i }`, { opacity: ring( now - 1 )[ i ] }, 0 );
		tl.to( `#stone-${ i }`, { opacity: lit( now )[ i ], duration: 0.5 }, 0.1 );
		tl.to( `#lit-${ i }`, { opacity: ring( now )[ i ], duration: 0.5 }, 0.1 );

	} );

	if ( now === parkedFrom ) {

		tl.show( '#parked-mark', d.cue( 'parked' ), { scale: 0.8 } );
		tl.hide( '#dead-mark', d.cue( 'parked' ) );

	}

}

const details = {

	'grave-intro'( d ) {

		const { tl } = d, dotX = ( i ) => 760 + ( i % 9 ) * 126, dotY = ( i ) => 330 + Math.floor( i / 9 ) * 104;

		d.add( group( 'tried', [
			text( SAFE.x, 440, '20+', { size: 220, weight: 900, fill: C.sun } ),
			text( SAFE.x + 8, 520, 'ideas tried', { size: 48, weight: 700 } ),
		] ) );
		d.add( group( 'dots', Array.from( { length: 26 }, ( _, i ) => circle( dotX( i ), dotY( i ), 34, { cls: 'dot', fill: C.panel, stroke: C.dim, sw: 3 } ) ) ) );
		d.add( group( 'kept', Array.from( { length: 9 }, ( _, i ) => group( null, [
			circle( dotX( i ), dotY( i ), 34, { fill: '#1d3320', stroke: C.good, sw: 4 } ),
			check( dotX( i ), dotY( i ), 30 ),
		], { cls: 'dot' } ) ) ) );
		d.add( group( 'lost', Array.from( { length: 17 }, ( _, i ) => group( null, [
			circle( dotX( i + 9 ), dotY( i + 9 ), 34, { fill: C.ground, stroke: C.faint, sw: 3 } ),
			cross( dotX( i + 9 ), dotY( i + 9 ), 26, { stroke: C.faint } ),
		], { cls: 'dot' } ) ) ) );
		d.add( text( dotX( 8 ) + 34, dotY( 0 ) - 54, 'kept', { id: 'kept-note', size: 30, weight: 700, fill: C.good, anchor: 'end' } ) );
		d.add( text( dotX( 8 ) + 34, dotY( 26 ) + 82, 'did not make it', { id: 'lost-note', size: 30, weight: 700, fill: C.dim, anchor: 'end' } ) );

		tl.show( '#tried', 0.2, { x: - 24 } );
		tl.show( '#dots .dot', 0.4, { stagger: 0.03, scale: 0.3, duration: 0.3 } );
		tl.show( '#kept .dot', d.cue( 'Here are the ones', - 0.7 ), { stagger: 0.03, duration: 0.25 } );
		tl.show( '#kept-note', d.cue( 'Here are the ones', - 0.5 ) );
		tl.show( '#lost .dot', d.cue( 'Here are the ones' ), { stagger: 0.03, duration: 0.25 } );
		tl.show( '#lost-note', d.cue( "didn't make it" ) );

	},

	'grave-order'( d ) {

		const { tl } = d, ray = ( x ) => 500 - 0.2 * ( x - 110 );

		d.add( group( 'node', [
			rect( 210, 330, 220, 190, { fill: C.sun, 'fill-opacity': 0.12, stroke: C.sun, sw: 4, rx: 4 } ),
			rect( 500, 300, 250, 220, { fill: C.violet, 'fill-opacity': 0.12, stroke: C.violet, sw: 4, rx: 4 } ),
			arrow( 110, ray( 110 ), 840, ray( 840 ), { stroke: C.bounce, sw: 5, head: 20 } ),
			circle( 110, ray( 110 ), 9, { fill: C.bounce } ),
		] ) );
		d.add( group( 'sorted', [
			circle( 210, ray( 210 ), 11, { fill: C.ground, stroke: C.bounce, sw: 5 } ),
			circle( 500, ray( 500 ), 11, { fill: C.ground, stroke: C.bounce, sw: 5 } ),
			text( 228, 374, '1st', { size: 30, weight: 700, fill: C.sun, mono: true } ),
			text( 518, 344, '2nd', { size: 30, weight: 700, fill: C.violet, mono: true } ),
		] ) );
		d.add( group( 'axis', [
			line( 465, 284, 465, 540, { stroke: C.dim, sw: 3, dash: '8 8' } ),
			text( 465, 272, 'split axis', { size: 24, fill: C.dim, anchor: 'middle' } ),
		] ) );
		d.add( chip( SAFE.x, 572, 380, 60, 'sort: two distances', { id: 'way-sort', color: C.warn, size: 28 } ) );
		d.add( chip( SAFE.x + 404, 572, 380, 60, 'guess: one sign', { id: 'way-guess', color: C.dim, size: 28 } ) );
		d.add( text( SAFE.x + 594, 668, 'usually right', { id: 'guess-right', size: 26, weight: 700, fill: C.good, anchor: 'middle' } ) );
		d.add( text( SAFE.x + 190, 668, 'not free', { id: 'sort-cost', size: 26, weight: 700, fill: C.warn, anchor: 'middle' } ) );

		// four wires and five comparators: what the idea became

		const wx = 900, wy = ( i ) => 330 + i * 56, cx = [ 60, 60, 130, 130, 200 ], pairs = [[ 0, 1 ], [ 2, 3 ], [ 0, 2 ], [ 1, 3 ], [ 1, 2 ]];

		d.add( group( 'network', [
			[ 0, 1, 2, 3 ].map( ( i ) => line( wx, wy( i ), wx + 260, wy( i ), { stroke: C.kids[ i ], sw: 4 } ) ),
			pairs.map( ( [ a, b ], i ) => {

				const x = wx + cx[ i ] + ( i === 1 || i === 3 ? 22 : 0 );
				return [ line( x, wy( a ), x, wy( b ), { stroke: C.ink, sw: 4 } ), circle( x, wy( a ), 8 ), circle( x, wy( b ), 8 ) ];

			} ),
			text( wx + 130, 584, 'with four children:', { size: 26, fill: C.dim, anchor: 'middle' } ),
			text( wx + 130, 624, 'the sorting network', { size: 30, weight: 700, fill: C.good, anchor: 'middle' } ),
		] ) );

		d.add( verdict( 'r-fast', 340, '30% faster once', 'in one case', C.good ) );
		d.add( verdict( 'r-slow', 460, 'Slower in most', 'of the others' ) );

		tl.show( '#node', 0.5 );
		tl.show( '#sorted', d.cue( 'Sort the two children' ), { scale: 0.6 } );
		tl.show( '#way-sort', d.cue( 'by actual distance' ), { y: 14 } );
		tl.show( '#axis', d.cue( 'instead of guessing' ) );
		tl.show( '#way-guess', d.cue( 'instead of guessing', 0.3 ), { y: 14 } );
		tl.show( '#r-fast', d.cue( '30 percent' ), { x: 24 } );
		tl.show( '#r-slow', d.cue( 'slower in most' ), { x: 24 } );
		tl.show( '#guess-right', d.cue( 'the guess is usually right' ) );
		tl.show( '#sort-cost', d.cue( "the extra work isn't free" ) );
		tl.show( '#network', d.cue( 'With four children' ), { x: 24 } );

	},

	'grave-prune'( d ) {

		const { tl } = d, rows = [[ 'n7', 3 ], [ 'n12', 6 ], [ 'n4', 7 ], [ 'n9', 9 ]], rowY = ( i ) => 318 + i * 68, hit = 5;
		const tx = ( t ) => 570 + t * 60;

		d.add( group( 'stack', [
			text( SAFE.x + 80, 300, 'node', { size: 24, fill: C.dim, anchor: 'middle' } ),
			rows.map( ( [ name, t ], i ) => group( null, [
				rect( SAFE.x, rowY( i ), 160, 56, { fill: C.panel, stroke: C.ink, sw: 3, rx: 6 } ),
				text( SAFE.x + 80, rowY( i ) + 38, name, { size: 28, mono: true, anchor: 'middle' } ),
			], { cls: t > hit ? 'late' : 'early' } ) ),
			text( SAFE.x + 80, rowY( 4 ) + 22, 'the stack', { size: 26, weight: 700, anchor: 'middle' } ),
		] ) );
		d.add( group( 'dist', [
			text( SAFE.x + 250, 300, '+ distance', { size: 24, fill: C.sun, anchor: 'middle' } ),
			rows.map( ( [ , t ], i ) => group( null, [
				rect( SAFE.x + 170, rowY( i ), 160, 56, { fill: C.sun, 'fill-opacity': 0.16, stroke: C.sun, sw: 3, rx: 6 } ),
				text( SAFE.x + 250, rowY( i ) + 38, t, { size: 28, mono: true, anchor: 'middle', weight: 700 } ),
			], { cls: t > hit ? 'cell late' : 'cell early' } ) ),
		] ) );

		// the same entries along the ray, and the closest hit so far

		d.add( group( 'along', [
			arrow( tx( 0 ), 500, tx( 10 ) + 10, 500, { stroke: C.bounce, sw: 5, head: 20 } ),
			circle( tx( 0 ), 500, 9, { fill: C.bounce } ),
			rows.map( ( [ name, t ] ) => [
				line( tx( t ), 440, tx( t ), 500, { stroke: C.dim, sw: 2.5, dash: '4 6' } ),
				group( null, [
					rect( tx( t ) - 27, 380, 54, 60, { fill: C.panel, stroke: C.ink, sw: 3, rx: 6 } ),
					text( tx( t ), 419, name, { size: 22, mono: true, anchor: 'middle' } ),
				], { cls: t > hit ? 'late' : 'early' } ),
			] ),
		] ) );
		d.add( group( 'hit', [
			rect( tx( hit ), 330, tx( 10 ) - tx( hit ) + 10, 250, { fill: C.warn, 'fill-opacity': 0.07, stroke: 'none' } ),
			line( tx( hit ), 330, tx( hit ), 580, { stroke: C.good, sw: 4 } ),
			polygon( [[ tx( hit ), 500 ], [ tx( hit ) - 16, 474 ], [ tx( hit ) + 16, 474 ]], { fill: C.good } ),
			text( tx( hit ) - 14, 566, 'closest hit', { size: 26, weight: 700, fill: C.good, anchor: 'end' } ),
			text( tx( hit ) + 18, 568, 'already passed', { size: 26, fill: C.warn } ),
		] ) );
		d.add( group( 'dropped', rows.map( ( [ , t ], i ) => t > hit ? group( null, [
			cross( tx( t ), 350, 30 ),
			cross( SAFE.x + 362, rowY( i ) + 28, 30 ),
		], { cls: 'drop' } ) : '' ) ) );
		d.add( group( 'rare', [
			check( SAFE.x + 420, 656, 26 ),
			text( SAFE.x + 448, 666, 'Nearest first: stale entries are rare', { size: 30, weight: 700 } ),
		] ) );

		d.add( verdict( 'r-fast', 316, '1.5× on one case', null, C.good ) );
		d.add( verdict( 'r-slow', 378, 'Up to 25% slower elsewhere', null ) );
		d.add( verdict( 'r-stack', 440, 'Stack doubled', null ) );
		d.add( group( 'wide', [
			text( RX, 516, 'Three more tries, on the wide tree', { size: 26, weight: 700 } ),
			text( RX, 558, '10% fewer node visits', { id: 'w-nodes', size: 30, fill: C.good, weight: 700 } ),
			text( RX, 600, 'the same triangle tests', { id: 'w-tris', size: 30, fill: C.dim, weight: 700 } ),
			text( RX, 642, 'slower', { id: 'w-slow', size: 30, fill: C.warn, weight: 900 } ),
		] ) );

		tl.show( '#stack', 0.5 );
		tl.show( '#along', 0.7 );
		tl.show( '#dist', d.cue( 'Store each stack entry' ), { x: - 20 } );
		tl.show( '#hit', d.cue( 'drop entries' ) );
		tl.show( '#dropped .drop', d.cue( 'drop entries', 0.5 ), { stagger: 0.2, scale: 0.5 } );
		tl.to( '#stack .late, #dist .late, #along .late', { opacity: 0.35, duration: 0.4 }, d.cue( 'drop entries', 0.6 ) );
		tl.show( '#r-fast', d.cue( 'one and a half times' ), { x: 24 } );
		tl.show( '#r-slow', d.cue( 'up to 25 percent' ), { x: 24 } );
		tl.show( '#r-stack', d.cue( 'The stack doubled' ), { x: 24 } );
		tl.pulse( '#dist .cell', d.cue( 'The stack doubled', 0.2 ), { amount: 1.1 } );
		tl.show( '#wide', d.cue( 'I tried it three more times' ), { x: 24 } );
		tl.show( '#w-nodes', d.cue( 'It removed 10 percent' ) );
		tl.show( '#w-tris', d.cue( 'but almost none' ) );
		tl.show( '#w-slow', d.cue( 'it came out slower' ) );
		tl.show( '#rare', d.cue( 'Once children are sorted' ), { y: 14 } );

	},

	'grave-eager'( d ) {

		const { tl } = d, unit = 112, steps = [ 'node', 'leaf', 'leaf', 'node', 'leaf', 'node', 'leaf', 'leaf' ];
		const cellOf = ( kind, x, y ) => [
			rect( x + 5, y, unit - 10, 76, { fill: kind === 'node' ? C.panel : C.good, 'fill-opacity': kind === 'node' ? 1 : 0.16, stroke: kind === 'node' ? C.ink : C.good, sw: 3, rx: 8 } ),
			text( x + unit / 2, y + 47, kind, { size: 26, weight: 700, anchor: 'middle' } ),
		];

		// a step for every node and every leaf, and the same work in steps that take a node with its leaves

		const fused = [[ 0, 3 ], [ 3, 2 ], [ 5, 3 ]];

		d.add( group( 'plain', [
			text( SAFE.x, 316, 'One loop step for each', { size: 30, weight: 700 } ),
			steps.map( ( kind, i ) => group( null, cellOf( kind, SAFE.x + i * unit, 340 ), { cls: 'step' } ) ),
			text( SAFE.x + 8 * unit + 24, 392, '8 steps', { id: 'plain-n', size: 36, weight: 900, mono: true } ),
		] ) );
		d.add( group( 'eager', [
			text( SAFE.x, 500, 'Eager: a leaf is tested with its parent', { size: 30, weight: 700, fill: C.sun } ),
			fused.map( ( [ from, count ] ) => group( null, [
				rect( SAFE.x + from * unit - 3, 516, count * unit + 6, 108, { fill: C.sun, 'fill-opacity': 0.1, stroke: C.sun, sw: 4, rx: 14 } ),
				steps.slice( from, from + count ).map( ( kind, j ) => cellOf( kind, SAFE.x + ( from + j ) * unit, 532 ) ),
			], { cls: 'step' } ) ),
			text( SAFE.x + 8 * unit + 24, 584, '3 steps', { id: 'eager-n', size: 36, weight: 900, mono: true, fill: C.good } ),
			text( SAFE.x + 8 * unit + 24, 624, 'each heavier', { id: 'eager-w', size: 26, weight: 700, fill: C.warn } ),
		] ) );

		d.add( verdict( 'r-rays', 380, 'Rays 5% slower', null ) );
		d.add( verdict( 'r-closest', 580, 'Closest point 15% slower', null ) );

		tl.show( '#plain', 0.5 );
		tl.show( '#plain-n', d.cue( 'There were fewer steps' ) );
		tl.show( '#eager', d.cue( 'Test a leaf child' ) );
		tl.show( '#eager .step', d.cue( 'Test a leaf child', 0.2 ), { stagger: 0.25, y: - 30 } );
		tl.show( '#eager-n', d.cue( 'There were fewer steps' ) );
		tl.show( '#eager-w', d.cue( 'each step cost more' ) );
		tl.pulse( '#eager .step', d.cue( 'each step cost more' ), { amount: 1.05 } );
		tl.show( '#r-rays', d.cue( 'rays were 5 percent' ), { x: 24 } );
		tl.show( '#r-closest', d.cue( 'For closest point' ), { x: 24 } );

	},

	'grave-eight'( d ) {

		const { tl } = d, full = 1060, k = C.kids;
		const kidsRow = ( x, y, count ) => Array.from( { length: count }, ( _, i ) => rect( x + i * 44, y, 34, 34, { fill: k[ i % 4 ], 'fill-opacity': 0.25, stroke: k[ i % 4 ], sw: 3, rx: 5 } ) );

		// both records, to scale

		const four = strip( SAFE.x, 330, full * 64 / 80, [
			{ n: 4, label: 'origin, scale', color: C.dim },
			{ n: 6, label: '4 boxes', color: C.sun },
			{ n: 6, label: '4 children', color: C.violet },
		], { id: 'four', h: 84 } );

		const eight = strip( SAFE.x, 530, full, [
			{ n: 4, label: 'origin, scale', color: C.dim },
			{ n: 4, label: 'indices, masks', color: C.violet },
			{ n: 12, label: '8 boxes', color: C.sun },
		], { id: 'eight', h: 84 } );

		d.add( group( 'four-all', [
			text( SAFE.x, 312, [ 'Four-wide  ', [ '64 bytes', C.dim ]], { size: 30, weight: 700 } ),
			kidsRow( SAFE.x + 330, 284, 4 ),
			four.svg,
		] ) );
		d.add( group( 'eight-all', [
			text( SAFE.x, 512, [ 'Eight-wide  ', [ '80 bytes', C.dim ]], { id: 'eight-name', size: 30, weight: 700, fill: C.sun } ),
			kidsRow( SAFE.x + 350, 484, 8 ),
			eight.svg,
		] ) );
		d.add( chip( SAFE.x + full - 240, 470, 240, 50, 'as in tinybvh', { id: 'credit', color: C.violet, size: 26 } ) );
		d.add( group( 'won', [
			check( SAFE.x + 560, 302, 28 ),
			text( SAFE.x + 588, 312, 'won on instances and camera rays', { size: 26, weight: 700, fill: C.good } ),
		] ) );

		d.add( verdict( 'r-best', 380, '10% faster at best', null, C.good ) );
		d.add( verdict( 'r-worst', 580, '20% slower at worst', null ) );

		tl.show( '#four-all', 0.5 );
		tl.show( '#eight-all', d.cue( 'The full compressed', - 0.2 ), { y: 16 } );
		tl.show( '#credit', d.cue( 'as in tinybvh' ), { x: 24 } );
		tl.show( '#r-best', d.cue( 'At best' ), { x: 24 } );
		tl.show( '#r-worst', d.cue( 'at worst' ), { x: 24 } );
		tl.show( '#won', d.cue( 'Four-wide won' ), { x: - 20 } );

	},

	'grave-splits'( d ) {

		const { tl } = d;
		const long = [[ 30, 262 ], [ 470, 80 ], [ 458, 132 ]];
		const left = [[[ 60, 90 ], [ 130, 70 ], [ 100, 140 ]], [[ 150, 150 ], [ 215, 130 ], [ 190, 200 ]], [[ 50, 170 ], [ 110, 180 ], [ 70, 225 ]]];
		const right = [[[ 300, 215 ], [ 370, 200 ], [ 340, 265 ]], [[ 390, 225 ], [ 455, 210 ], [ 430, 275 ]]];
		const cut = 250, on = ( a, b ) => [ cut, a[ 1 ] + ( b[ 1 ] - a[ 1 ] ) * ( cut - a[ 0 ] ) / ( b[ 0 ] - a[ 0 ] ) ];
		const longLeft = [ long[ 0 ], on( long[ 0 ], long[ 1 ] ), on( long[ 0 ], long[ 2 ] ) ], longRight = [ on( long[ 0 ], long[ 1 ] ), long[ 1 ], long[ 2 ], on( long[ 0 ], long[ 2 ] ) ];

		const bounds = ( shapes, pad = 8 ) => {

			const xs = shapes.flat().map( ( p ) => p[ 0 ] ), ys = shapes.flat().map( ( p ) => p[ 1 ] );
			return [ Math.min( ...xs ) - pad, Math.min( ...ys ) - pad, Math.max( ...xs ) - Math.min( ...xs ) + pad * 2, Math.max( ...ys ) - Math.min( ...ys ) + pad * 2 ];

		};

		const side = ( id, ox, oy, name, fill, boxes, pieces, extra = [] ) => group( id, [
			text( ox, oy - 16, name, { size: 30, weight: 700, fill } ),
			`<g transform="translate(${ ox } ${ oy })">`,
			extra,
			[ ...left, ...right ].map( ( points ) => polygon( points, { fill: '#3a424c', stroke: C.dim, sw: 1.5, 'stroke-linejoin': 'round' } ) ),
			pieces,
			boxes.map( ( [ shapes, color, trim = [ 0, 0 ] ] ) => rect( bounds( shapes )[ 0 ] + trim[ 0 ], bounds( shapes )[ 1 ], bounds( shapes )[ 2 ] - trim[ 0 ] - trim[ 1 ], bounds( shapes )[ 3 ], { fill: color, 'fill-opacity': 0.08, stroke: color, sw: 4, rx: 4 } ) ),
			'</g>',
		] );

		const a = bounds( [ long, ...left ] ), b = bounds( right );

		d.add( side( 'whole', SAFE.x, 316, 'One leaf per triangle', C.ink, [[[ long, ...left ], C.sun ], [ right, C.bounce ]],
			polygon( long, { fill: C.sun, 'fill-opacity': 0.5, stroke: C.sun, sw: 2.5, 'stroke-linejoin': 'round' } ),
			group( 'overlap', rect( Math.max( a[ 0 ], b[ 0 ] ), Math.max( a[ 1 ], b[ 1 ] ), Math.min( a[ 0 ] + a[ 2 ], b[ 0 ] + b[ 2 ] ) - Math.max( a[ 0 ], b[ 0 ] ), Math.min( a[ 1 ] + a[ 3 ], b[ 1 ] + b[ 3 ] ) - Math.max( a[ 1 ], b[ 1 ] ), { fill: C.warn, 'fill-opacity': 0.3, stroke: 'none' } ) ) ) );
		d.add( text( SAFE.x + b[ 0 ] + b[ 2 ] / 2, 316 + b[ 1 ] + b[ 3 ] + 34, 'boxes overlap', { id: 'overlap-note', size: 26, weight: 700, fill: C.warn, anchor: 'middle' } ) );

		d.add( side( 'split', SAFE.x + 570, 316, 'Split: one triangle, two leaves', C.sun, [[[ longLeft, ...left ], C.sun, [ 0, 12 ]], [[ longRight, ...right ], C.bounce, [ 12, 0 ]]], [
			polygon( longLeft, { fill: C.sun, 'fill-opacity': 0.5, stroke: C.sun, sw: 2.5, 'stroke-linejoin': 'round' } ),
			polygon( longRight, { fill: C.bounce, 'fill-opacity': 0.5, stroke: C.bounce, sw: 2.5, 'stroke-linejoin': 'round' } ),
			line( cut, 40, cut, 300, { stroke: C.ink, sw: 3, dash: '8 8' } ),
		] ) );
		d.add( text( SAFE.x + 570 + cut, 634, 'no overlap', { id: 'clear-note', size: 26, weight: 700, fill: C.good, anchor: 'middle' } ) );
		d.add( text( SAFE.x + 570 + cut, 674, 'hundreds of lines of code', { id: 'lines', size: 26, fill: C.dim, anchor: 'middle' } ) );

		d.add( verdict( 'r-same', 316, 'No faster', 'on the benchmark scenes' ) );
		d.add( verdict( 'r-build', 426, 'Build time doubled', null ) );
		d.add( verdict( 'r-sponza', 508, 'Sponza: +60%', 'shadow rays', C.good ) );
		d.add( chip( RX, 596, 300, 64, 'Parked', { id: 'parked', color: C.sun, size: 34, weight: 900 } ) );

		tl.show( '#whole', 0.5 );
		tl.show( '#split', d.cue( 'Let a triangle appear' ), { x: 24 } );
		tl.show( '#overlap, #overlap-note', d.cue( 'overlap less', - 0.6 ) );
		tl.show( '#clear-note', d.cue( 'overlap less' ) );
		tl.show( '#lines', d.cue( 'Hundreds of lines' ) );
		tl.show( '#r-same', d.cue( 'it was no faster' ), { x: 24 } );
		tl.show( '#r-build', d.cue( 'build time doubled' ), { x: 24 } );
		tl.show( '#r-sponza', d.cue( 'On Sponza' ), { x: 24 } );
		tl.show( '#parked', d.cue( 'parked' ), { scale: 0.7 } );

	},

	'grave-tricks'( d ) {

		const { tl } = d, cw = 540, ch = 172, cardX = ( i ) => SAFE.x + ( i % 2 ) * ( cw + 24 ), cardY = ( i ) => 280 + Math.floor( i / 2 ) * ( ch + 22 );

		const pictures = [

			// a triangle and the axes of its own space
			( x, y ) => [
				line( x - 44, y + 34, x + 30, y + 6, { stroke: C.sun, sw: 3.5 } ),
				line( x - 44, y + 34, x - 62, y - 30, { stroke: C.sun, sw: 3.5 } ),
				polygon( [[ x - 20, y + 10 ], [ x + 40, y - 14 ], [ x - 4, y - 44 ]], { fill: '#3a424c', stroke: C.ink, sw: 3, 'stroke-linejoin': 'round' } ),
			],

			// a select in place of a branch
			( x, y ) => [
				path( `M ${ x - 56 } ${ y } L ${ x - 20 } ${ y } L ${ x + 10 } ${ y - 30 } L ${ x + 50 } ${ y - 30 } M ${ x - 20 } ${ y } L ${ x + 10 } ${ y + 30 } L ${ x + 50 } ${ y + 30 }`, { stroke: C.faint, sw: 3.5, dash: '6 7' } ),
				line( x - 56, y, x + 50, y, { stroke: C.sun, sw: 4.5 } ),
				circle( x - 56, y, 8, { fill: C.sun } ),
				circle( x + 50, y, 8, { fill: C.sun } ),
			],

			// a point far from the plane of a triangle
			( x, y ) => [
				line( x - 60, y + 36, x + 60, y + 10, { stroke: C.dim, sw: 3, dash: '6 7' } ),
				polygon( [[ x - 30, y + 30 ], [ x + 30, y + 16 ], [ x - 6, y + 42 ]], { fill: '#3a424c', stroke: C.ink, sw: 3, 'stroke-linejoin': 'round' } ),
				line( x + 6, y - 40, x + 16, y + 14, { stroke: C.sun, sw: 3.5 } ),
				circle( x + 6, y - 40, 9, { fill: C.bounce } ),
			],

			// two words of the sixteen of a node
			( x, y ) => Array.from( { length: 16 }, ( _, i ) => rect( x - 62 + ( i % 8 ) * 16, y - 18 + Math.floor( i / 8 ) * 20, 12, 16, { fill: i === 5 || i === 13 ? C.sun : C.faint, 'fill-opacity': i === 5 || i === 13 ? 1 : 0.5, rx: 2 } ) ),

		];

		const names = [[ 'Triangles in local space', 'no transform per triangle' ], [ 'Selects, not branches', 'for the closest feature' ], [ 'Plane too far: reject', 'before the full test' ], [ 'Read two words', 'not the whole node' ]];

		d.add( group( 'cards', names.map( ( [ name, note ], i ) => group( `card-${ i }`, [
			panel( cardX( i ), cardY( i ), cw, ch ),
			pictures[ i ]( cardX( i ) + 96, cardY( i ) + ch / 2 ),
			text( cardX( i ) + 190, cardY( i ) + 80, name, { size: 30, weight: 700 } ),
			text( cardX( i ) + 190, cardY( i ) + 118, note, { size: 24, fill: C.dim } ),
		] ) ) ) );

		// where each landed: at zero

		const zero = RX + 290, span = 270, ay = 420, landed = [ - 36, - 12, 12, 34 ];

		d.add( group( 'scale', [
			line( zero - span, ay, zero + span, ay, { stroke: C.dim, sw: 3 } ),
			line( zero - span, ay - 12, zero - span, ay + 12, { stroke: C.dim, sw: 3 } ),
			line( zero + span, ay - 12, zero + span, ay + 12, { stroke: C.dim, sw: 3 } ),
			line( zero, ay - 70, zero, ay + 30, { stroke: C.ink, sw: 3 } ),
			text( zero, ay + 66, '0', { size: 34, weight: 900, anchor: 'middle', mono: true } ),
			text( zero - span, ay + 44, '20% slower', { size: 26, fill: C.warn } ),
			text( zero + span, ay + 44, '20% faster', { size: 26, fill: C.good, anchor: 'end' } ),
		] ) );
		d.add( group( 'landed', landed.map( ( x ) => circle( zero + x, ay - 24, 10, { cls: 'dot', fill: C.sun, stroke: C.ground, sw: 3 } ) ) ) );
		d.add( group( 'r-zero', [
			text( zero, 566, 'All four: about zero', { size: 38, weight: 900, anchor: 'middle' } ),
			text( zero, 606, 'within a couple of percent', { size: 26, fill: C.dim, anchor: 'middle' } ),
		] ) );

		[ 'Test triangles in local space', 'Pick the closest feature', 'Reject triangles', 'read only its two words' ].forEach( ( phrase, i ) => tl.show( `#card-${ i }`, d.cue( phrase ), { y: 16 } ) );
		tl.show( '#scale', d.cue( 'Each one was plausible' ) );
		tl.show( '#landed .dot', d.cue( 'Each one landed' ), { stagger: 0.15, y: - 60 } );
		tl.show( '#r-zero', d.cue( 'within a couple' ), { y: 14 } );

	},

	'grave-lesson'( d ) {

		const { tl } = d;
		const numeral = ( n, y ) => [ circle( SAFE.x + 36, y - 16, 36, { fill: C.sun } ), text( SAFE.x + 36, y, n, { size: 44, weight: 900, fill: C.ground, anchor: 'middle', mono: true } ) ];

		d.add( group( 'one', [
			numeral( 1, 330 ),
			text( SAFE.x + 104, 318, [[ 'More state per thread', C.sun ], ' often costs more' ], { size: 50, weight: 900 } ),
			text( SAFE.x + 104, 372, 'than the work it saves', { size: 36, fill: C.dim, weight: 700 } ),
		] ) );
		d.add( group( 'two', [
			numeral( 2, 548 ),
			text( SAFE.x + 104, 536, [ 'Measure on ', [ 'more than one scene', C.sun ]], { size: 50, weight: 900 } ),
		] ) );

		const bx = 1300, base = 520;

		d.add( group( 'bars', [
			line( bx - 30, base, bx + 500, base, { stroke: C.dim, sw: 3 } ),
			group( 'win', [
				rect( bx, base - 150, 90, 150, { fill: C.good, 'fill-opacity': 0.25, stroke: C.good, sw: 3.5, rx: 6 } ),
				text( bx + 45, base - 166, '+50%', { size: 32, weight: 900, fill: C.good, anchor: 'middle', mono: true } ),
				text( bx + 45, base + 36, 'one', { size: 24, fill: C.dim, anchor: 'middle' } ),
			] ),
			group( 'loss', [
				[ 0, 1, 2 ].map( ( i ) => rect( bx + 150 + i * 110, base, 90, 75, { fill: C.warn, 'fill-opacity': 0.25, stroke: C.warn, sw: 3.5, rx: 6 } ) ),
				text( bx + 305, base + 116, '−25%', { size: 32, weight: 900, fill: C.warn, anchor: 'middle', mono: true } ),
				text( bx + 305, base - 16, 'the others', { size: 24, fill: C.dim, anchor: 'middle' } ),
			] ),
		] ) );

		tl.show( '#one', d.cue( 'on a GPU', - 0.2 ), { x: - 24 } );
		tl.show( '#two', d.cue( 'And always measure', - 0.1 ), { x: - 24 } );
		tl.show( '#bars', d.cue( 'because a 50 percent', - 0.3 ) );
		tl.show( '#win', d.cue( 'because a 50 percent' ), { y: 20 } );
		tl.show( '#loss', d.cue( 'a 25 percent loss' ), { y: - 20 } );

	},

};

export default function ( d ) {

	const now = d.id === 'grave-intro' ? - 1 : d.id === 'grave-lesson' ? STONES.length : STONES.findIndex( ( stone ) => stone.id === d.id );
	const stone = STONES[ now ];

	stones( d, now );

	if ( stone ) {

		d.add( text( SAFE.x, 230, stone.title, { id: 'title', size: 52, weight: 900 } ) );
		d.tl.show( '#title', 0.15, { x: - 24 } );

	} else if ( now >= STONES.length ) {

		d.add( text( SAFE.x, 230, 'What the failures taught', { id: 'title', size: 52, weight: 900 } ) );
		d.tl.show( '#title', 0.15, { x: - 24 } );

	}

	details[ d.id ]( d );

}
