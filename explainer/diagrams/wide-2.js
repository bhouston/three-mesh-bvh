// Collapsing a binary tree into a four-wide one: the three ways a node can share four slots between its two
// subtrees, what each costs in the area of the wide nodes it makes, and the bottom-up walk that picks the cheapest.

import { area, build, collapse, isLeaf, layoutTree, makeScene, nodesOf, view } from '../shared/bvh2d.js';
import { C, SAFE, group, line, panel, rect } from '../shared/draw.js';
import { text } from './_wide.js';

// The dynamic program of `collapse` in bvh2d.js, keeping what it works out: for every node, the cost of the
// best use of 1 to 4 slots, and the nodes that fill them.
function solve( root ) {

	const cost = new Map(), give = new Map();

	const walk = ( node ) => {

		if ( isLeaf( node ) ) return cost.set( node, [ 0, 0, 0, 0, 0 ] );

		walk( node.left );
		walk( node.right );

		const costs = [ 0, 0, Infinity, Infinity, Infinity ], gives = [ 0, 0, 0, 0, 0 ];

		for ( let k = 2; k <= 4; k ++ ) {

			for ( let i = 1; i < k; i ++ ) {

				const total = cost.get( node.left )[ i ] + cost.get( node.right )[ k - i ];
				if ( total < costs[ k ] ) [ costs[ k ], gives[ k ] ] = [ total, i ];

			}

			if ( costs[ k - 1 ] < costs[ k ] && k > 2 ) [ costs[ k ], gives[ k ] ] = [ costs[ k - 1 ], - 1 ];

		}

		costs[ 1 ] = area( node ) + costs[ 4 ];
		cost.set( node, costs );
		give.set( node, gives );

	};

	walk( root );

	const slots = ( node, k ) => {

		if ( isLeaf( node ) || k === 1 ) return [ node ];

		const i = give.get( node )[ k ];
		return i === - 1 ? slots( node, k - 1 ) : [ ...slots( node.left, i ), ...slots( node.right, k - i ) ];

	};

	// the wide nodes that a subtree becomes when it is given one slot
	const made = ( node ) => isLeaf( node ) ? [] : [ node, ...slots( node, 4 ).flatMap( made ) ];

	return { cost, slots, made };

}

export default function ( d ) {

	const { tl } = d;

	const scene = makeScene( { count: 16, seed: 25 } );
	const root = build( scene, { targetLeafSize: 2 } ), nodes = nodesOf( root );
	const { cost, slots, made } = solve( root );

	// the three ways to share the four slots of the root: `i` to its left subtree and the rest to its right

	const options = [ 1, 2, 3 ].map( ( i ) => {

		const filled = [ ...slots( root.left, i ), ...slots( root.right, 4 - i ) ];
		return { i, filled, made: filled.map( made ), cost: cost.get( root.left )[ i ] + cost.get( root.right )[ 4 - i ] };

	} );

	const best = options.reduce( ( a, b ) => b.cost < a.cost ? b : a ), naive = options[ 1 ], worst = Math.max( ...options.map( ( option ) => option.cost ) );

	// what is drawn is what the library would build

	const built = collapse( root ).children.map( ( child ) => child.binary );
	if ( best.filled.length !== built.length || best.filled.some( ( node, j ) => node !== built[ j ] ) ) throw new Error( 'wide-2: the cheapest option is not the collapse.' );

	// the boxes of an option over the triangles: its four slots, and the wide nodes below them, which also cost

	const boxes = ( v, option, sw ) => option.filled.map( ( node, j ) => [
		option.made[ j ].slice( 1 ).map( ( below ) => v.box( below, { stroke: C.kids[ j ], sw: sw * 0.5, opacity: 0.7 } ) ),
		v.box( node, { stroke: C.kids[ j ], sw, fill: C.kids[ j ], 'fill-opacity': isLeaf( node ) ? 0 : 0.1, dash: isLeaf( node ) ? `${ sw * 2 } ${ sw * 2 }` : undefined } ),
	] );

	// ---- left, top: the triangles and the boxes

	const LW = 724, v = view( SAFE.x, 170, LW, LW * 9 / 16 );

	d.add( group( 'scene', [
		rect( SAFE.x, 170, LW, LW * 9 / 16, { fill: '#101318', stroke: C.edge, sw: 2, rx: 10 } ),
		scene.map( ( item ) => v.triangle( item ) ),
	] ) );

	d.add( group( 'binary-boxes', nodes.filter( ( node ) => ! isLeaf( node ) ).map( ( node ) => v.box( node, { stroke: C.dim, sw: 2, opacity: Math.max( 0.25, 0.9 - node.depth * 0.2 ) } ) ) ) );
	d.add( options.map( ( option ) => group( `big${ option.i }`, boxes( v, option, 5 ) ) ) );

	// ---- left, bottom: the binary tree

	const TY = 640, places = layoutTree( root, ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ], { x: SAFE.x, y: TY, w: LW, levelH: 58 } );
	const box = ( node, opts ) => rect( places.get( node ).x - 19, places.get( node ).y - 14, 38, 28, { rx: 6, sw: 2.5, ...opts } );

	d.add( group( 'tree', [
		nodes.filter( ( node ) => node.parent ).map( ( node ) => line( places.get( node.parent ).x, places.get( node.parent ).y, places.get( node ).x, places.get( node ).y, { stroke: C.edge, sw: 3 } ) ),
		nodes.map( ( node ) => box( node, { fill: C.panel, stroke: isLeaf( node ) ? C.faint : C.dim } ) ),
	] ) );

	// bottom-up: a node is solved after the nodes below it
	const order = nodes.filter( ( node ) => ! isLeaf( node ) ).sort( ( a, b ) => b.depth - a.depth || a.id - b.id );

	d.add( group( 'walk', order.map( ( node ) => box( node, { cls: 'solved', fill: C.sun, stroke: C.ink } ) ) ) );
	d.add( box( root, { id: 'root-on', stroke: C.sun, sw: 5, fill: C.panel } ) );
	d.add( options.map( ( option ) => group( `pick${ option.i }`, option.filled.map( ( node, j ) => box( node, { fill: C.kids[ j ], stroke: C.ink } ) ) ) ) );

	// ---- right: the three options, each with its slots, its boxes and its cost

	const RX = 880, RW = SAFE.right - RX, ROW = 190, rowY = ( option ) => 170 + ( option.i - 1 ) * ( ROW + 12 );

	// before them, the question: a wide node has four slots, and which nodes of the binary tree fill them?

	d.add( group( 'ask', [
		text( RX + RW / 2, 400, 'Four slots to fill', { size: 44, weight: 900, anchor: 'middle' } ),
		[ 0, 1, 2, 3 ].map( ( j ) => [
			rect( RX + RW / 2 - 368 + j * 184 + 8, 440, 168, 120, { cls: 'empty', stroke: C.kids[ j ], sw: 4, rx: 12, dash: '14 10' } ),
			text( RX + RW / 2 - 368 + j * 184 + 92, 520, '?', { cls: 'empty', size: 56, weight: 900, anchor: 'middle', fill: C.kids[ j ] } ),
		] ),
	] ) );
	const BAR = 330, BX = RX + 566, SQ = 38;

	for ( const option of options ) {

		const y = rowY( option ), mv = view( RX + 252, y + 12, 295, 166 );
		const square = ( j ) => RX + 28 + j * ( SQ + 6 ) + ( j >= option.i ? 18 : 0 );
		let x = BX;

		d.add( group( `row${ option.i }`, [
			panel( RX, y, RW, ROW ),
			text( RX + 28, y + 80, `${ option.i } + ${ 4 - option.i }`, { size: 52, weight: 900, mono: true } ),
			group( `squares${ option.i }`, option.filled.map( ( node, j ) => rect( square( j ), y + 112, SQ, SQ, { fill: C.kids[ j ], rx: 6 } ) ) ),
			rect( RX + 252, y + 12, 295, 166, { fill: '#101318', rx: 6 } ),
			scene.map( ( item ) => mv.triangle( item, { sw: 1, fill: '#2c333b', stroke: C.faint } ) ),
			boxes( mv, option, 3 ),
		] ) );

		// the cost, one piece for each wide node that the option makes

		d.add( group( `bar${ option.i }`, option.made.flatMap( ( list, j ) => list.map( ( node, n ) => {

			const w = area( node ) / worst * BAR, piece = rect( x + 1.5, y + 70, Math.max( w - 3, 2 ), 50, { cls: 'piece', fill: C.kids[ j ], 'fill-opacity': n === 0 ? 0.95 : 0.5, rx: 4 } );

			x += w;
			return piece;

		} ) ) ) );

		if ( Math.abs( x - BX - option.cost / worst * BAR ) > 0.01 ) throw new Error( 'wide-2: the pieces of a cost do not add up to it.' );

		d.add( rect( RX, y, RW, ROW, { id: `frame${ option.i }`, stroke: C.good, sw: 5, rx: 14 } ) );

	}

	d.add( text( BX, rowY( options[ 0 ] ) + 52, 'area of the wide nodes', { id: 'cost-label', size: 24, fill: C.dim } ) );
	d.add( text( BX, rowY( best ) + 162, 'cheapest', { id: 'cheapest', size: 30, weight: 700, fill: C.good } ) );

	// ---- right, bottom: where it is from, and what it is like

	const BY = 792;

	d.add( group( 'credit', [
		panel( RX, BY, 520, 92, { accent: C.sun } ),
		text( RX + 30, BY + 40, 'Ylitie, Karras, Laine', { size: 30, weight: 700 } ),
		text( RX + 496, BY + 40, '2017', { size: 30, weight: 700, fill: C.sun, anchor: 'end', mono: true } ),
		text( RX + 30, BY + 74, 'Compressed wide BVHs', { size: 24, fill: C.dim } ),
	] ) );

	const tag = ( id, y, words ) => group( id, [
		rect( RX + 540, y, RW - 540, 42, { fill: C.good, 'fill-opacity': 0.12, stroke: C.good, sw: 2, rx: 8 } ),
		text( RX + 540 + ( RW - 540 ) / 2, y + 30, words, { size: 26, weight: 700, anchor: 'middle' } ),
	] );

	d.add( tag( 'cached', BY, 'cached' ), tag( 'refit', BY + 50, 'a refit keeps the shape' ) );

	// ---- when

	const merge = d.cue( 'merge every node' ), pull = d.cue( 'pull one subtree' ), bottomUp = d.cue( 'Walk the tree' ), share = d.cue( 'for each node' ), surface = d.cue( 'where the cost' ), chosen = d.cue( 'you create', 0.3 );
	const others = options.filter( ( option ) => option !== naive );

	tl.show( '#scene', 0.2 );
	tl.show( '#binary-boxes', 0.5 );
	tl.show( '#tree', d.cue( 'binary tree', - 0.4 ) );
	tl.show( '#ask', d.cue( 'four-wide one', - 0.5 ), { y: 16 } );
	tl.hide( '#ask', merge - 0.2 );

	// with its grandchildren: two slots each

	tl.to( '#binary-boxes', { opacity: 0.25, duration: 0.4 }, merge );
	tl.show( `#big${ naive.i }, #pick${ naive.i }`, merge + 0.1 );
	tl.show( `#row${ naive.i }`, merge + 0.1, { x: 24 } );

	// or one subtree further up, and the other closed

	others.forEach( ( option ) => tl.show( `#row${ option.i }`, pull, { x: 24 } ) );
	if ( best !== naive ) {

		tl.hide( `#big${ naive.i }, #pick${ naive.i }`, pull + 0.2 );
		tl.show( `#big${ best.i }, #pick${ best.i }`, pull + 0.4 );

	}

	options.filter( ( option ) => option !== naive && option !== best ).forEach( ( option ) => tl.set( `#big${ option.i }, #pick${ option.i }`, { opacity: 0 }, 0 ) );

	tl.show( '#credit', d.cue( 'dynamic program' ), { y: 16 } );

	// bottom-up, and at each node the cheapest of the three

	tl.to( `#pick${ best.i }`, { opacity: 0.25, duration: 0.3 }, bottomUp );
	tl.show( '#walk .solved', bottomUp + 0.2, { duration: 0.25, stagger: ( share - bottomUp - 0.5 ) / order.length, scale: 0.4 } );
	tl.hide( '#walk', share + 0.4 );
	tl.to( `#pick${ best.i }`, { opacity: 1, duration: 0.3 }, share + 0.4 );
	tl.show( '#root-on', share, { scale: 1.6 } );
	options.forEach( ( option ) => tl.pulse( `#squares${ option.i }`, d.cue( 'share four slots' ) + ( option.i - 1 ) * 0.15, { amount: 1.2 } ) );

	tl.show( '#cost-label', surface );
	tl.show( '.piece', d.cue( 'surface area' ), { duration: 0.3, stagger: 0.04, x: - 20 } );

	options.forEach( ( option ) => tl.set( `#frame${ option.i }`, { opacity: 0 }, 0 ) );
	tl.to( `#frame${ best.i }`, { opacity: 1, duration: 0.3 }, chosen );
	tl.show( '#cheapest', chosen, { x: - 16 } );
	options.filter( ( option ) => option !== best ).forEach( ( option ) => tl.to( `#row${ option.i }, #bar${ option.i }`, { opacity: 0.4, duration: 0.4 }, chosen ) );

	tl.show( '#cached', d.cue( 'cached' ), { x: 24 } );
	tl.show( '#refit', d.cue( 'a refit' ), { x: 24 } );

}
