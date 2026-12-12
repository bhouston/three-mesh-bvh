// One ray through the four children of a node, twice: in the order of the slots, and nearest first.
// Both are traced, so the leaves that open and the triangles that are tested are those of the loop.

import { build, collapse, hitBox, hitTriangle, makeScene, pointAt, ray, traceWide, view } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line } from '../shared/draw.js';
import { text } from './_node.js';

// The loop of traceWide, with the children that were hit taken nearest first or in the order of their slots.
function trace( root, aRay, nearest ) {

	const stack = [], opened = [];
	let closest = Infinity, hit = null, current = { node: root };

	while ( current !== null ) {

		if ( current.node ) {

			const hits = current.node.children.map( ( box, slot ) => [ hitBox( aRay, box, closest ), slot ] ).filter( ( [ t ] ) => t >= 0 );

			if ( nearest ) hits.sort( ( a, b ) => a[ 0 ] - b[ 0 ] || a[ 1 ] - b[ 1 ] );
			if ( hits.length > 1 ) stack.push( { wide: current.node, slots: hits.slice( 1 ).map( ( [ , slot ] ) => slot ) } );

			if ( hits.length > 0 ) {

				current = current.node.children[ hits[ 0 ][ 1 ] ];
				continue;

			}

		} else {

			for ( const item of current.leaf.triangles ) {

				const t = hitTriangle( aRay, item );
				if ( t >= 0 && t < closest ) [ closest, hit ] = [ t, item ];

			}

			opened.push( current.leaf );

		}

		if ( stack.length === 0 ) break;

		const entry = stack.at( - 1 );

		current = entry.wide.children[ entry.slots.shift() ];
		if ( entry.slots.length === 0 ) stack.pop();

	}

	return { opened, triangles: opened.reduce( ( sum, leaf ) => sum + leaf.triangles.length, 0 ), t: closest, hit };

}

export default function ( d ) {

	const { tl } = d;

	const scene = makeScene( { count: 40, seed: 2 } ), root = collapse( build( scene, { targetLeafSize: 2 } ) );
	const aim = ray( [ 15.7, 0.5 ], [ Math.cos( 150 * Math.PI / 180 ), Math.sin( 150 * Math.PI / 180 ) ] );
	const slots = trace( root, aim, false ), sorted = trace( root, aim, true ), check = traceWide( root, aim );
	const entry = root.children.map( ( child ) => hitBox( aim, child ) ), order = entry.map( ( _, slot ) => slot ).sort( ( a, b ) => entry[ a ] - entry[ b ] );

	if ( sorted.triangles !== check.triangles || sorted.t !== check.t || slots.t !== sorted.t || entry.some( ( t ) => t < 0 ) ) throw new Error( 'sort-1: the traces disagree.' );

	d.add( text( SAFE.x, 230, 'Which child first?', { id: 'head', size: 52, weight: 900 } ) );

	// the picture is cut to the node: its left side, and the start of the ray on the right
	const LEFT = root.min[ 0 ] - 0.2, PW = 846, S = PW / ( 15.9 - LEFT ), TOP = 326, PY = TOP - ( 9 - root.max[ 1 ] ) * S, BOTTOM = PY + ( 9 - root.min[ 1 ] ) * S, last = entry[ order.at( - 1 ) ] + 1.5;

	// one of the two pictures: `rank` is the place of each slot in the order of the visit
	const picture = ( id, x, title, fill, result, rank ) => {

		const v = view( x - LEFT * S, PY, 16 * S, 9 * S ), from = v.point( aim.origin ), to = v.point( pointAt( aim, result.t ) ), far = v.point( pointAt( aim, last ) );
		const tested = new Set( result.opened.flatMap( ( leaf ) => leaf.triangles ) );

		return group( id, [
			text( x, TOP - 26, title, { cls: 'title', size: 40, weight: 700, fill } ),
			group( null, scene.filter( ( item ) => ! tested.has( item ) ).map( ( item ) => v.triangle( item ) ), { cls: 'rest' } ),
			root.children.map( ( child, slot ) => group( null, [
				v.box( child, { fill: C.kids[ slot ], 'fill-opacity': 0.08, stroke: C.kids[ slot ], sw: 3.5 } ),
			], { cls: `kid kid${ slot }` } ) ),
			line( from[ 0 ], from[ 1 ], far[ 0 ], far[ 1 ], { cls: 'beyond', stroke: C.bounce, sw: 3, dash: '4 10', opacity: 0.7 } ),

			// the leaves in the order they are opened, with the triangles that are tested
			result.opened.map( ( leaf ) => group( null, [
				v.box( leaf, { stroke: fill, sw: 2.5 } ),
				leaf.triangles.map( ( item ) => v.triangle( item, { fill, 'fill-opacity': 0.55, stroke: fill } ) ),
			], { cls: 'open' } ) ),

			line( from[ 0 ], from[ 1 ], to[ 0 ], to[ 1 ], { cls: 'ray', stroke: C.bounce, sw: 5 } ),
			circle( from[ 0 ], from[ 1 ], 9, { fill: C.bounce } ),
			group( null, [
				v.triangle( result.hit, { fill: C.good, stroke: C.good } ),
				circle( to[ 0 ], to[ 1 ], 11, { fill: C.good, stroke: C.ground, sw: 3 } ),
			], { cls: 'hit' } ),

			root.children.map( ( child, slot ) => {

				const [ bx, by ] = v.point( [ child.max[ 0 ], child.max[ 1 ] ] );

				return group( null, [
					circle( bx - 4, by + 4, 22, { fill: C.kids[ slot ] } ),
					text( bx - 4, by + 15, rank.indexOf( slot ) + 1, { size: 30, weight: 900, mono: true, anchor: 'middle', fill: C.ground } ),
				], { cls: `rank rank${ rank.indexOf( slot ) }` } );

			} ),

			group( null, [
				text( x, BOTTOM + 78, result.triangles, { cls: 'n', size: 64, weight: 900, mono: true, fill } ),
				text( x + ( result.triangles > 9 ? 96 : 58 ), BOTTOM + 72, 'triangles tested', { size: 32, fill: C.dim } ),
			], { cls: 'count' } ),
		] );

	};

	d.add( picture( 'slots', SAFE.x, 'Slot order', C.warn, slots, [ 0, 1, 2, 3 ] ) );
	d.add( picture( 'near', SAFE.right - PW, 'Nearest first', C.good, sorted, order ) );

	// 1. in the order of the slots, the farthest child is opened first

	const first = d.cue( 'the order you visit' ), each = 2.4 / slots.opened.length;

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#slots', 0.3 );
	tl.show( '#slots .rank', first, { stagger: 0.6, scale: 0.3 } );
	tl.show( '#slots .open', first, { stagger: each, duration: 0.25 } );
	tl.show( '#slots .count', first );
	tl.count( '#slots .n', first, 0, slots.triangles, { duration: 2.4, ease: 'none' } );
	tl.show( '#slots .hit', first + 2.4, { scale: 0.3 } );

	// 2. nearest first: the hit is found at once, and nothing behind it opens

	const early = d.cue( 'Find a close hit early' );

	tl.show( '#near', early, { x: 24 } );
	tl.show( '#near .rank0', early + 0.3, { scale: 0.3 } );
	tl.show( '#near .open', early + 0.5, { stagger: 0.2, duration: 0.25 } );
	tl.show( '#near .hit', early + 0.8, { scale: 0.3 } );
	tl.show( '#near .count', early + 0.8 );
	tl.to( order.slice( 1 ).map( ( slot ) => `#near .kid${ slot }` ).join( ', ' ) + ', #near .rest, #near .beyond', { opacity: 0.3, duration: 0.5, stagger: 0.08 }, d.cue( 'skip every box' ) );
	tl.show( '#near .rank1, #near .rank2, #near .rank3', d.cue( 'by distance' ), { stagger: 0.25, scale: 0.3 } );
	tl.pulse( '#near .title', d.cue( 'nearest first' ), { amount: 1.08 } );

}
