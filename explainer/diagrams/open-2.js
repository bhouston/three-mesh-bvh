// Every idea that was tried, as a tile: most fade, a few made things worse, nine held up. Then where they came from.

import { random } from '../shared/bvh2d.js';
import { C, SAFE, group, line, path, rect, text } from '../shared/draw.js';

// [ name, a second line, what became of it ]
const IDEAS = [
	[ 'Four-wide nodes', '', 'win' ],
	[ 'Quantized nodes', '', 'win' ],
	[ 'Sorting network', '', 'win' ],
	[ 'Branchless node test', '', 'win' ],
	[ 'Leaves by the heuristic', '', 'win' ],
	[ 'Inline triangles', '', 'win' ],
	[ 'One-condition', 'triangle test', 'win' ],
	[ 'Deferred results', '', 'win' ],
	[ 'Object-space', 'closest point', 'win' ],
	[ 'Distance order', 'binary tree', 'flat' ],
	[ 'Stack pruning', 'binary tree', 'flat' ],
	[ 'Stack pruning', 'wide tree', 'worse' ],
	[ 'Stack pruning', 'first hit', 'flat' ],
	[ 'Stack pruning', 'drop three', 'worse' ],
	[ 'Eager leaves', 'rays', 'worse' ],
	[ 'Eager leaves', 'closest point', 'worse' ],
	[ 'Eight-wide nodes', '', 'flat' ],
	[ 'Spatial splits', '', 'flat' ],
	[ 'Local-space triangles', '', 'flat' ],
	[ 'Select-based', 'triangle test', 'flat' ],
	[ 'Plane reject', '', 'flat' ],
	[ 'Two-word reads', '', 'flat' ],
	[ '3×3 edge matrix', '', 'flat' ],
	[ 'Packed corners', '', 'flat' ],
	[ 'Collapse costs', '', 'flat' ],
];

// [ kind, name, year, what came from it ]
const SOURCES = [
	[ 'paper', 'Wald et al.', '2008', [ 'Four-wide nodes' ]],
	[ 'paper', 'Ylitie et al.', '2017', [ 'Quantized nodes' ]],
	[ 'paper', 'Möller–Trumbore', '1997', [ 'Triangle test' ]],
	[ 'engine', 'Embree', '', [ 'Object-space', 'closest point' ]],
	[ 'engine', 'tinybvh', '', [ 'Deferred results' ]],
];

const TINT = { win: C.good, worse: C.warn };

export default function ( d ) {

	const { tl } = d;

	// the tiles in a shuffled order, so that what held up is spread over the grid

	const rand = random( 23 ), order = IDEAS.map( ( idea ) => [ rand(), idea ] ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] ).map( ( [ , idea ] ) => idea );
	const cols = 5, rows = 5, gap = 16, tw = ( SAFE.w - gap * ( cols - 1 ) ) / cols, th = ( SAFE.h - gap * ( rows - 1 ) ) / rows;

	d.add( group( 'grid', order.map( ( [ name, sub, fate ], i ) => {

		const x = SAFE.x + ( i % cols ) * ( tw + gap ), y = SAFE.y + Math.floor( i / cols ) * ( th + gap ), cx = x + tw / 2, cy = y + th / 2;

		return group( null, [
			rect( x, y, tw, th, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14 } ),
			TINT[ fate ] ? rect( x, y, tw, th, { fill: TINT[ fate ], 'fill-opacity': 0.16, stroke: TINT[ fate ], sw: 4, rx: 14, cls: 'glow' } ) : '',
			text( cx, cy + ( sub ? - 6 : 10 ), name, { size: 26, weight: 700, anchor: 'middle' } ),
			sub ? text( cx, cy + 30, [[ sub, C.dim ]], { size: 24, anchor: 'middle' } ) : '',
		], { cls: `tile ${ fate }` } );

	} ) ) );

	// where the ideas came from

	const cw = ( SAFE.w - 32 * 4 ) / 5, ch = 330, cy = 190;

	const glyph = ( kind, x, y ) => kind === 'paper'
		? [ path( `M ${ x } ${ y } h 34 l 16 16 v 48 h -50 z M ${ x + 34 } ${ y } v 16 h 16`, { stroke: C.sun, sw: 3 } ), [ 30, 42, 54 ].map( ( dy ) => line( x + 10, y + dy, x + 40, y + dy, { stroke: C.sun, sw: 3, opacity: 0.6 } ) ) ]
		: [ rect( x, y + 6, 58, 52, { stroke: C.bounce, sw: 3, rx: 8 } ), path( `M ${ x + 16 } ${ y + 22 } l 10 10 l -10 10 M ${ x + 32 } ${ y + 44 } h 12`, { stroke: C.bounce, sw: 3 } ) ];

	d.add( group( 'sources', SOURCES.map( ( [ kind, name, year, gave ], i ) => {

		const x = SAFE.x + i * ( cw + 32 ), tint = kind === 'paper' ? C.sun : C.bounce;

		return group( `source${ i }`, [
			rect( x, cy, cw, ch, { fill: C.panel, stroke: C.edge, sw: 2, rx: 16 } ),
			rect( x, cy + 16, 6, ch - 32, { fill: tint, rx: 3 } ),
			glyph( kind, x + 32, cy + 34 ),
			text( x + cw - 28, cy + 76, [[ year || 'engine', C.dim ]], { size: 26, mono: true, anchor: 'end' } ),
			text( x + 32, cy + 168, name, { size: 30, weight: 700 } ),
			line( x + 32, cy + 200, x + cw - 32, cy + 200, { stroke: C.edge, sw: 2 } ),
			gave.map( ( part, j ) => text( x + 32, cy + 250 + j * 36, [[ part, C.good ]], { size: 28 } ) ),
		], { cls: 'source' } );

	} ) ) );

	// what an idea has to pay off on

	const limits = [ 'GPU', 'WebGPU', 'browser' ], lw = 480, ly = 610, lh = 230, lgap = ( SAFE.w - lw * 3 ) / 2;

	d.add( group( 'limits', limits.map( ( name, i ) => {

		const x = SAFE.x + i * ( lw + lgap );

		return group( `limit${ i }`, [
			rect( x, ly, lw, lh, { stroke: C.faint, sw: 3, rx: 20, dash: '10 10' } ),
			group( null, [
				rect( x, ly, lw, lh, { fill: '#241d12', stroke: C.sun, sw: 4, rx: 20 } ),
				text( x + lw / 2, ly + lh / 2 + 32, name, { size: 92, weight: 900, anchor: 'middle' } ),
			], { cls: 'on' } ),
			i > 0 ? text( x - lgap / 2, ly + lh / 2 + 22, [[ '·', C.dim ]], { size: 80, weight: 900, anchor: 'middle' } ) : '',
		] );

	} ) ) );

	tl.show( '#grid .tile', 0.1, { duration: 0.3, stagger: 0.06, scale: 0.7 } );

	tl.to( '#grid .flat', { opacity: 0.32, duration: 0.5, stagger: 0.05 }, d.cue( 'didn\'t give consistent gains', - 0.3 ) );
	tl.show( '#grid .worse .glow', d.cue( 'a few made things worse' ), { duration: 0.3, stagger: 0.15 } );
	tl.pulse( '#grid .worse', d.cue( 'a few made things worse', 0.1 ), { amount: 1.05 } );

	const held = d.cue( 'the ones that held up' );

	tl.to( '#grid .worse', { opacity: 0.4, duration: 0.5 }, held - 0.2 );
	tl.show( '#grid .win .glow', held, { duration: 0.35, stagger: 0.07 } );
	tl.pulse( '#grid .win', held + 0.1, { amount: 1.06, duration: 0.6 } );

	// the best of the ones that did not hold up come back at the end
	tl.to( '#grid .flat, #grid .worse', { keyframes: [ { opacity: 0.75 }, { opacity: 0.28 } ], duration: 1.3, ease: 'power1.inOut' }, d.cue( 'the best of the ones that didn\'t', - 0.2 ) );

	const papers = d.cue( 'It comes from' );

	tl.hide( '#grid', papers, { duration: 0.4 } );
	tl.show( '#source0, #source1, #source2', d.cue( 'papers', - 0.15 ), { y: 24, stagger: 0.18 } );
	tl.show( '#source3', d.cue( 'Embree', - 0.1 ), { y: 24 } );
	tl.show( '#source4', d.cue( 'tinybvh', - 0.1 ), { y: 24 } );

	// three places an idea has to pay off in, empty until each is named
	tl.show( '#limit0, #limit1, #limit2', d.cue( 'The work was' ), { duration: 0.4, stagger: 0.1 } );
	tl.show( '#limit0 .on', d.cue( 'on a GPU' ), { scale: 0.85 } );
	tl.show( '#limit1 .on', d.cue( 'through WebGPU' ), { scale: 0.85 } );
	tl.show( '#limit2 .on', d.cue( 'in a browser' ), { scale: 0.85 } );

}
