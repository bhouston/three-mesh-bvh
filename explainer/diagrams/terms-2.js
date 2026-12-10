// The slab test, as two intervals of the ray that overlap or do not. Then the surface area heuristic:
// the same triangles split two ways, and what each split is expected to cost.

import { area, random, triangle, view } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, path, rect, text } from '../shared/draw.js';

const gap = 24, pw = ( SAFE.w - gap ) / 2;

// One box and one ray. The ray runs left to right, so a distance along it is a place across the panel,
// and the intervals of the two slabs can be drawn right under the crossings they come from.
function slab( id, px, from, slope, hit ) {

	const top = 250, bottom = 640, right = px + pw - 36;
	const box = { x0: px + 190, x1: px + 430, y0: 330, y1: 450 };
	const yAt = ( x ) => from[ 1 ] - ( x - from[ 0 ] ) * slope, xAt = ( y ) => from[ 0 ] + ( from[ 1 ] - y ) / slope;
	const end = Math.min( right, xAt( top + 18 ) ); // the ray stays in the panel
	const xs = [ box.x0, box.x1 ], ys = [ xAt( box.y1 ), xAt( box.y0 ) ];
	const rows = [ 700, 752 ], bar = 34, both = [ Math.max( xs[ 0 ], ys[ 0 ] ), Math.min( xs[ 1 ], ys[ 1 ] ) ];
	const drop = ( x, color ) => line( x, yAt( x ), x, rows[ 1 ] + bar, { stroke: color, sw: 2, dash: '4 7', opacity: 0.7 } );

	return group( id, [
		rect( px, top, pw, bottom - top, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14 } ),
		group( `${ id }-x`, [
			rect( box.x0, top, box.x1 - box.x0, bottom - top, { fill: C.sun, 'fill-opacity': 0.1 } ),
			xs.map( ( x ) => line( x, top, x, bottom, { stroke: C.sun, sw: 3 } ) ),
		] ),
		group( `${ id }-y`, [
			rect( px, box.y0, pw, box.y1 - box.y0, { fill: C.violet, 'fill-opacity': 0.12 } ),
			[ box.y0, box.y1 ].map( ( y ) => line( px, y, px + pw, y, { stroke: C.violet, sw: 3 } ) ),
		] ),
		rect( box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0, { fill: '#232a33', stroke: C.ink, sw: 4, rx: 3 } ),
		group( `${ id }-ray`, [
			line( from[ 0 ], from[ 1 ], end, yAt( end ), { stroke: C.bounce, sw: 5, cls: 'ray', draw: true } ),
			circle( from[ 0 ], from[ 1 ], 10, { fill: C.bounce } ),
		] ),
		group( `${ id }-xt`, [
			xs.map( ( x ) => [ drop( x, C.sun ), circle( x, yAt( x ), 9, { fill: C.sun, stroke: C.ground, sw: 2.5 } ) ] ),
			rect( xs[ 0 ], rows[ 0 ], xs[ 1 ] - xs[ 0 ], bar, { fill: C.sun, rx: 6 } ),
			text( px + 20, rows[ 0 ] + 27, [[ 'x', C.sun ]], { size: 32, weight: 700, mono: true } ),
		] ),
		group( `${ id }-yt`, [
			ys.map( ( x ) => [ drop( x, C.violet ), circle( x, yAt( x ), 9, { fill: C.violet, stroke: C.ground, sw: 2.5 } ) ] ),
			rect( ys[ 0 ], rows[ 1 ], ys[ 1 ] - ys[ 0 ], bar, { fill: C.violet, rx: 6 } ),
			text( px + 20, rows[ 1 ] + 27, [[ 'y', C.violet ]], { size: 32, weight: 700, mono: true } ),
		] ),
		group( `${ id }-axis`, [
			line( px + 60, 818, right, 818, { stroke: C.faint, sw: 2 } ),
			path( `M ${ right - 12 } 810 L ${ right } 818 L ${ right - 12 } 826`, { stroke: C.faint, sw: 2 } ),
			text( right, 856, [[ 'distance along the ray', C.dim ]], { size: 24, anchor: 'end' } ),
		] ),
		group( `${ id }-end`, hit ? [
			rect( both[ 0 ], rows[ 0 ] - 10, both[ 1 ] - both[ 0 ], rows[ 1 ] + bar + 20 - rows[ 0 ], { fill: C.good, 'fill-opacity': 0.25, stroke: C.good, sw: 4, rx: 8 } ),
			line( both[ 0 ], yAt( both[ 0 ] ), both[ 1 ], yAt( both[ 1 ] ), { stroke: C.good, sw: 11 } ),
			text( px + 60, 866, [[ 'overlap: hit', C.good ]], { size: 40, weight: 900 } ),
		] : [
			rect( both[ 1 ], rows[ 0 ] - 10, both[ 0 ] - both[ 1 ], rows[ 1 ] + bar + 20 - rows[ 0 ], { fill: C.warn, 'fill-opacity': 0.25, stroke: C.warn, sw: 4, rx: 8, dash: '8 7' } ),
			text( px + 60, 866, [[ 'no overlap: miss', C.warn ]], { size: 40, weight: 900 } ),
		] ),
	] );

}

// The cheapest way to cut the triangles in two along one axis, as the builder looks for it.
function bestSplit( items, axis ) {

	const box = ( list ) => ( { min: [ 0, 1 ].map( ( a ) => Math.min( ...list.map( ( item ) => item.min[ a ] ) ) ), max: [ 0, 1 ].map( ( a ) => Math.max( ...list.map( ( item ) => item.max[ a ] ) ) ) } );
	const sorted = [ ...items ].sort( ( a, b ) => a.center[ axis ] - b.center[ axis ] ), parent = box( items );
	let best = null;

	for ( let i = 1; i < sorted.length; i ++ ) {

		const sides = [ sorted.slice( 0, i ), sorted.slice( i ) ].map( ( list ) => ( { list, box: box( list ), chance: area( box( list ) ) / area( parent ) } ) );
		const cost = sides.reduce( ( sum, side ) => sum + side.chance * side.list.length, 0 );

		if ( best === null || cost < best.cost ) best = { sides, cost, parent };

	}

	return best;

}

export default function ( d ) {

	const { tl } = d;

	d.add( text( SAFE.x, 216, 'Slab test', { id: 'head-slab', size: 52, weight: 900 } ) );
	d.add( slab( 'hit', SAFE.x, [ SAFE.x + 50, 610 ], 0.6, true ) );
	d.add( slab( 'miss', SAFE.x + pw + gap, [ SAFE.x + pw + gap + 50, 625 ], 0.4, false ) );

	const planes = d.cue( 'the two planes' ), overlap = d.cue( 'intervals overlap' );

	tl.show( '#hit, #miss', 0.2, { y: 16, stagger: 0.15 } );
	tl.show( '#hit-ray, #miss-ray', 0.5, { duration: 0.2 } );
	tl.draw( '#hit-ray .ray, #miss-ray .ray', 0.6, { duration: 0.9 } );
	tl.show( '#head-slab', d.cue( 'slab test', - 0.1 ), { x: - 24 } );
	tl.show( '#hit-x, #miss-x', planes - 0.5 );
	tl.show( '#hit-xt, #miss-xt', planes - 0.2 );
	tl.show( '#hit-axis, #miss-axis', planes - 0.2 );
	tl.show( '#hit-y, #miss-y', d.cue( 'on each axis', - 0.2 ) );
	tl.show( '#hit-yt, #miss-yt', d.cue( 'on each axis', 0.1 ) );
	tl.show( '#hit-end', overlap - 0.2, { duration: 0.3 } );
	tl.show( '#miss-end', overlap + 0.25, { duration: 0.3 } );

	// the heuristic

	const sah = d.cue( 'The surface area heuristic' );

	tl.hide( '#hit, #miss, #head-slab', sah - 0.1, { duration: 0.3 } );

	// two clumps of triangles, side by side: cut between them, or cut across both

	const rand = random( 12 ), width = 10, height = 4;
	const scene = [ 1.9, 8.1 ].flatMap( ( cx ) => Array.from( { length: 5 }, () => {

		const x = cx + ( rand() - 0.5 ) * 2.6, y = height / 2 + ( rand() - 0.5 ) * 2.9, turn = rand() * Math.PI * 2;
		return triangle( [ 0, 1, 2 ].map( ( i ) => [ x + Math.cos( turn + i * 2.1 ) * ( 0.3 + rand() * 0.25 ), y + Math.sin( turn + i * 2.1 ) * ( 0.3 + rand() * 0.25 ) ] ) );

	} ) );

	const splits = [ 1, 0 ].map( ( axis ) => bestSplit( scene, axis ) ), cheaper = splits[ 0 ].cost < splits[ 1 ].cost ? 0 : 1;
	const tints = [ C.sun, C.bounce ], unit = ( pw - 80 ) / Math.max( ...splits.map( ( split ) => split.cost ) );

	d.add( text( SAFE.x, 216, 'Surface area heuristic', { id: 'head-sah', size: 52, weight: 900 } ) );

	splits.forEach( ( { sides, parent }, i ) => {

		const px = SAFE.x + i * ( pw + gap ), v = view( px + 40, 318, pw - 80, 280, width, height );
		const percent = sides.map( ( side ) => Math.round( side.chance * 100 ) );
		let x = px + 40;

		d.add( group( `split${ i }`, [
			rect( px, 250, pw, 640, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14 } ),
			i === cheaper ? rect( px, 250, pw, 640, { stroke: C.good, sw: 5, rx: 14, cls: 'best' } ) : '',
			v.box( parent, { stroke: C.faint, sw: 3 } ),
			scene.map( ( item ) => v.triangle( item ) ),
			sides.map( ( side, j ) => group( null, [
				v.box( side.box, { fill: tints[ j ], 'fill-opacity': 0.13, stroke: tints[ j ], sw: 4 } ),
			], { cls: 'child' } ) ),
			sides.map( ( side, j ) => {

				// the chance of a child is outside its box: below the first, above the second
				const [ cx, cy ] = v.point( j === 0 ? side.box.min : side.box.max );
				return text( cx, cy + ( j === 0 ? 48 : - 14 ), [[ `${ percent[ j ] }%`, tints[ j ] ]], { size: 44, weight: 900, anchor: j === 0 ? 'start' : 'end', cls: 'chance' } );

			} ),
			group( null, [
				text( px + 40, 700, [[ `${ percent[ 0 ] }% × ${ sides[ 0 ].list.length }`, tints[ 0 ] ], [ '  +  ', C.dim ], [ `${ percent[ 1 ] }% × ${ sides[ 1 ].list.length }`, tints[ 1 ] ]], { size: 34, weight: 700, mono: true } ),
				text( px + pw - 40, 700, [[ 'chance × triangles', C.dim ]], { size: 24, anchor: 'end' } ),
				sides.map( ( side, j ) => {

					const w = side.chance * side.list.length * unit, part = rect( x, 730, w - 4, 48, { fill: tints[ j ], rx: 6 } );
					x += w;
					return part;

				} ),
			], { cls: 'cost' } ),
			text( px + 40, 846, [[ i === cheaper ? 'cheaper: split here' : 'more tests per ray', i === cheaper ? C.good : C.warn ]], { size: 36, weight: 900, cls: 'verdict' } ),
		] ) );

	} );

	tl.show( '#head-sah', sah + 0.2, { x: - 24 } );
	tl.show( '#split0, #split1', sah + 0.3, { y: 16, stagger: 0.15 } );
	tl.show( '.child', d.cue( 'how good trees', - 0.2 ), { duration: 0.35, stagger: 0.12 } );
	tl.show( '.chance', d.cue( 'The chance that', 0.1 ), { duration: 0.3, stagger: 0.12, scale: 0.6 } );
	tl.show( '.cost', d.cue( 'so you split', - 0.2 ), { y: 12, stagger: 0.15 } );
	tl.show( '.verdict', d.cue( 'expected cost' ), { stagger: 0.1 } );
	tl.show( '.best', d.cue( 'expected cost', 0.1 ) );

}
