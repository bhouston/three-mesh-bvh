// A small BVH in two dimensions, built, collapsed, quantized and traversed the way the WebGPU code of
// three-mesh-bvh does it in three. The diagrams draw what it computes, so their trees, boxes and counts are real.
// `node shared/bvh2d.js` checks it against a brute force search.

import { fileURLToPath } from 'url';
import { C, polygon, rect } from './draw.js';

// A repeatable random number generator, 0 to 1.
export function random( seed = 1 ) {

	return () => {

		seed = seed + 0x6D2B79F5 | 0;
		let t = Math.imul( seed ^ seed >>> 15, 1 | seed );
		t = t + Math.imul( t ^ t >>> 7, 61 | t ) ^ t;
		return ( ( t ^ t >>> 14 ) >>> 0 ) / 4294967296;

	};

}

const boundsOf = ( points ) => ( {
	min: [ Math.min( ...points.map( ( p ) => p[ 0 ] ) ), Math.min( ...points.map( ( p ) => p[ 1 ] ) ) ],
	max: [ Math.max( ...points.map( ( p ) => p[ 0 ] ) ), Math.max( ...points.map( ( p ) => p[ 1 ] ) ) ],
} );

const union = ( items ) => ( {
	min: [ Math.min( ...items.map( ( item ) => item.min[ 0 ] ) ), Math.min( ...items.map( ( item ) => item.min[ 1 ] ) ) ],
	max: [ Math.max( ...items.map( ( item ) => item.max[ 0 ] ) ), Math.max( ...items.map( ( item ) => item.max[ 1 ] ) ) ],
} );

// Half the perimeter of a box: in two dimensions it stands for the surface area of the heuristic.
export const area = ( box ) => ( box.max[ 0 ] - box.min[ 0 ] ) + ( box.max[ 1 ] - box.min[ 1 ] );

export function triangle( points, index = 0 ) {

	return { index, points, ...boundsOf( points ), center: [ ( points[ 0 ][ 0 ] + points[ 1 ][ 0 ] + points[ 2 ][ 0 ] ) / 3, ( points[ 0 ][ 1 ] + points[ 1 ][ 1 ] + points[ 2 ][ 1 ] ) / 3 ] };

}

/**
 * A scene of triangles in a world `width` by `height` (16 by 9 by default): triangles along an arc,
 * a dense cluster and a scatter, so that the tree is uneven the way a real one is.
 *
 * @param {Object} [options]
 * @param {number} [options.seed=7]
 * @param {number} [options.count=40] - The number of triangles.
 * @param {number} [options.size=0.45] - The typical radius of a triangle.
 * @returns {Array<Object>} Triangles: { index, points, min, max, center }.
 */
export function makeScene( { seed = 7, count = 40, width = 16, height = 9, size = 0.45 } = {} ) {

	const rand = random( seed ), triangles = [];

	const add = ( x, y, r ) => {

		const turn = rand() * Math.PI * 2;
		const points = [ 0, 1, 2 ].map( ( i ) => {

			const angle = turn + i * Math.PI * 2 / 3 + ( rand() - 0.5 ) * 0.9, radius = r * ( 0.7 + rand() * 0.6 );
			return [ Math.min( width - 0.1, Math.max( 0.1, x + Math.cos( angle ) * radius ) ), Math.min( height - 0.1, Math.max( 0.1, y + Math.sin( angle ) * radius ) ) ];

		} );

		triangles.push( triangle( points, triangles.length ) );

	};

	const arc = Math.round( count * 0.45 ), cluster = Math.round( count * 0.3 );

	for ( let i = 0; i < arc; i ++ ) {

		const angle = Math.PI * ( 0.15 + 0.9 * i / ( arc - 1 ) );
		add( width * 0.42 + Math.cos( angle ) * width * 0.3, height * 0.2 + Math.sin( angle ) * height * 0.62, size * ( 0.8 + rand() * 0.5 ) );

	}

	for ( let i = 0; i < cluster; i ++ ) add( width * ( 0.74 + rand() * 0.2 ), height * ( 0.12 + rand() * 0.3 ), size * ( 0.5 + rand() * 0.4 ) );
	while ( triangles.length < count ) add( width * ( 0.08 + rand() * 0.84 ), height * ( 0.1 + rand() * 0.8 ), size * ( 0.6 + rand() * 0.9 ) );

	return triangles;

}

/**
 * Builds a binary tree by the surface area heuristic, with the rule of three-mesh-bvh for ending a leaf:
 * at most `targetLeafSize` triangles is a leaf, and more are split only when that is expected to cost less
 * than testing them all (a node costs 1, a triangle 1.25).
 *
 * @param {Array<Object>} triangles
 * @param {Object} [options]
 * @param {number} [options.targetLeafSize=1] - 10 was the default, 1 leaves it to the heuristic.
 * @returns {Object} The root. A node is { id, depth, min, max, parent, left, right, axis } or, as a leaf, { ..., triangles }. Ids are in depth first order, so the left child of node i is i + 1.
 */
export function build( triangles, { targetLeafSize = 1, traversalCost = 1, triangleCost = 1.25 } = {} ) {

	let next = 0;

	const split = ( items, depth, parent ) => {

		const node = { id: next ++, depth, parent, ...union( items ) };

		let best = null, bestCost = triangleCost * items.length;

		if ( items.length > targetLeafSize ) {

			for ( const axis of [ 0, 1 ] ) {

				const sorted = [ ...items ].sort( ( a, b ) => a.center[ axis ] - b.center[ axis ] );

				for ( let i = 1; i < sorted.length; i ++ ) {

					const left = sorted.slice( 0, i ), right = sorted.slice( i );
					const cost = traversalCost + triangleCost * ( area( union( left ) ) * left.length + area( union( right ) ) * right.length ) / area( node );

					if ( cost < bestCost ) {

						bestCost = cost;
						best = { axis, left, right };

					}

				}

			}

		}

		if ( best === null ) return Object.assign( node, { triangles: items } );

		node.axis = best.axis;
		node.left = split( best.left, depth + 1, node );
		node.right = split( best.right, depth + 1, node );
		return node;

	};

	return split( triangles, 0, null );

}

export const isLeaf = ( node ) => node.triangles !== undefined;

// Every node below and including `node`, parents before children.
export function nodesOf( node, childrenOf = ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ] ) {

	return [ node, ...childrenOf( node ).flatMap( ( child ) => nodesOf( child, childrenOf ) ) ];

}

export const depthOf = ( node, childrenOf = ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ] ) => 1 + Math.max( 0, ...childrenOf( node ).map( ( child ) => depthOf( child, childrenOf ) ) );

/**
 * Collapses a binary tree into nodes of up to four children, as `getCollapse` does: for every node and for
 * 1 to 4 slots, the cheapest way to share the slots between its two subtrees, where a wide node costs its
 * surface area. A leaf takes one slot and no node of its own.
 *
 * @param {Object} root - The root of a binary tree.
 * @returns {Object} The wide root: { id, depth, min, max, binary, children }. A child is { slot, min, max, binary } with either `node`, a wide node, or `leaf`, the binary leaf whose triangles it holds.
 */
export function collapse( root ) {

	const cost = new Map(), give = new Map();

	const solve = ( node ) => {

		if ( isLeaf( node ) ) {

			cost.set( node, [ 0, 0, 0, 0, 0 ] );
			return;

		}

		solve( node.left );
		solve( node.right );

		const costs = [ 0, 0, Infinity, Infinity, Infinity ], gives = [ 0, 0, 0, 0, 0 ];

		for ( let k = 2; k <= 4; k ++ ) {

			for ( let i = 1; i < k; i ++ ) {

				const total = cost.get( node.left )[ i ] + cost.get( node.right )[ k - i ];

				if ( total < costs[ k ] ) {

					costs[ k ] = total;
					gives[ k ] = i;

				}

			}

			// fewer slots are used where that costs less

			if ( costs[ k - 1 ] < costs[ k ] && k > 2 ) {

				costs[ k ] = costs[ k - 1 ];
				gives[ k ] = - 1;

			}

		}

		costs[ 1 ] = area( node ) + costs[ 4 ];
		cost.set( node, costs );
		give.set( node, gives );

	};

	solve( root );

	const slots = ( node, k ) => {

		if ( isLeaf( node ) || k === 1 ) return [ node ];

		const i = give.get( node )[ k ];
		return i === - 1 ? slots( node, k - 1 ) : [ ...slots( node.left, i ), ...slots( node.right, k - i ) ];

	};

	let next = 0;

	const widen = ( binary, depth ) => {

		const wide = { id: next ++, depth, min: binary.min, max: binary.max, binary };

		wide.children = ( isLeaf( binary ) ? [ binary ] : slots( binary, 4 ) ).map( ( child, slot ) => ( { slot, min: child.min, max: child.max, binary: child, ...( isLeaf( child ) ? { leaf: child } : { node: widen( child, depth + 1 ) } ) } ) );

		return wide;

	};

	return widen( root, 0 );

}

export const wideChildren = ( wide ) => wide.children.filter( ( child ) => child.node ).map( ( child ) => child.node );

/**
 * The boxes of the children of a wide node in 8 bits a side, as `packNodes` stores them: an origin,
 * a power of two step per axis, and each side rounded outward to a whole number of steps from 0 to 255.
 *
 * @param {Object} wide - A wide node.
 * @returns {{origin: Array<number>, exponent: Array<number>, step: Array<number>, children: Array<{qMin: Array<number>, qMax: Array<number>, min: Array<number>, max: Array<number>}>}} `min` and `max` are the boxes as the GPU sees them.
 */
export function quantize( wide ) {

	const origin = wide.children.reduce( ( min, child ) => [ Math.min( min[ 0 ], child.min[ 0 ] ), Math.min( min[ 1 ], child.min[ 1 ] ) ], [ Infinity, Infinity ] );
	const top = wide.children.reduce( ( max, child ) => [ Math.max( max[ 0 ], child.max[ 0 ] ), Math.max( max[ 1 ], child.max[ 1 ] ) ], [ - Infinity, - Infinity ] );
	const exponent = [ 0, 1 ].map( ( axis ) => Math.max( Math.ceil( Math.log2( ( top[ axis ] - origin[ axis ] ) / 255 ) ), - 126 ) );
	const step = exponent.map( ( e ) => 2 ** e );

	const children = wide.children.map( ( child ) => {

		const qMin = [ 0, 1 ].map( ( axis ) => Math.min( Math.floor( ( child.min[ axis ] - origin[ axis ] ) / step[ axis ] ), 255 ) );
		const qMax = [ 0, 1 ].map( ( axis ) => Math.max( Math.ceil( ( child.max[ axis ] - origin[ axis ] ) / step[ axis ] ), 0 ) );

		return { qMin, qMax, min: qMin.map( ( q, axis ) => origin[ axis ] + q * step[ axis ] ), max: qMax.map( ( q, axis ) => origin[ axis ] + q * step[ axis ] ) };

	} );

	return { origin, exponent, step, children };

}

// A ray: `origin`, a `direction` of any length and how far it reaches.
export const ray = ( origin, direction, maxDist = Infinity ) => ( { origin, direction, maxDist } );

// Where a ray enters a box, by the slab test: -1 for a miss or an entry at or past `limit`.
export function hitBox( { origin, direction }, box, limit = Infinity ) {

	let t0 = 0, t1 = Infinity;

	for ( const axis of [ 0, 1 ] ) {

		const inv = 1 / direction[ axis ];
		const near = ( ( inv < 0 ? box.max : box.min )[ axis ] - origin[ axis ] ) * inv, far = ( ( inv < 0 ? box.min : box.max )[ axis ] - origin[ axis ] ) * inv;

		if ( Number.isNaN( near ) || Number.isNaN( far ) ) continue;

		t0 = Math.max( t0, near );
		t1 = Math.min( t1, far );

	}

	return t1 < t0 || t0 >= limit ? - 1 : t0;

}

// Where a ray enters a triangle: -1 for a miss.
export function hitTriangle( { origin, direction }, { points } ) {

	let nearest = Infinity;

	for ( let i = 0; i < 3; i ++ ) {

		const a = points[ i ], b = points[ ( i + 1 ) % 3 ];
		const ex = b[ 0 ] - a[ 0 ], ey = b[ 1 ] - a[ 1 ], det = ex * direction[ 1 ] - ey * direction[ 0 ];

		if ( Math.abs( det ) < 1e-12 ) continue;

		const ox = a[ 0 ] - origin[ 0 ], oy = a[ 1 ] - origin[ 1 ];
		const t = ( ex * oy - ey * ox ) / det, s = ( direction[ 0 ] * oy - direction[ 1 ] * ox ) / det;

		if ( t >= 0 && s >= 0 && s <= 1 ) nearest = Math.min( nearest, t );

	}

	return nearest === Infinity ? - 1 : nearest;

}

export const pointAt = ( { origin, direction }, t ) => [ origin[ 0 ] + direction[ 0 ] * t, origin[ 1 ] + direction[ 1 ] * t ];

function testLeaf( aRay, leaf, state, steps ) {

	const tests = leaf.triangles.map( ( item ) => {

		const t = hitTriangle( aRay, item ), closer = t >= 0 && t < state.closest;

		if ( closer ) Object.assign( state, { closest: t, hit: item } );
		return { triangle: item, t, closer };

	} );

	state.triangles += tests.length;
	steps.push( { kind: 'leaf', leaf, tests, closest: state.closest } );

}

/**
 * The first hit of a ray through a binary tree, as the loop worked before: a stack of nodes, both children
 * tested at their parent, and the child that the ray direction points away from on the split axis pushed first.
 * With `order: 'distance'` the nearer child is entered first instead.
 *
 * @returns {{steps: Array<Object>, nodes: number, triangles: number, written: number, maxStack: number, t: number, hit: ?Object}} `nodes` counts the 64-byte node reads, leaves included, and `written` the times a closer hit was recorded. A step is { kind: 'node', node, left, right, first, stack } with the entry distances of the children, or { kind: 'leaf', leaf, tests, closest }.
 */
export function traceBinary( root, aRay, { order = 'axis' } = {} ) {

	const state = { closest: aRay.maxDist, hit: null, triangles: 0 }, steps = [], stack = [ root ];
	let nodes = 0, maxStack = 1;

	while ( stack.length > 0 ) {

		const node = stack.pop();
		nodes ++;

		if ( isLeaf( node ) ) {

			testLeaf( aRay, node, state, steps );
			continue;

		}

		const left = hitBox( aRay, node.left, state.closest ), right = hitBox( aRay, node.right, state.closest );
		const leftFirst = order === 'axis' ? aRay.direction[ node.axis ] >= 0 : ( right < 0 || ( left >= 0 && left <= right ) );
		const [ near, far ] = leftFirst ? [[ node.left, left ], [ node.right, right ]] : [[ node.right, right ], [ node.left, left ]];

		if ( far[ 1 ] >= 0 ) stack.push( far[ 0 ] );
		if ( near[ 1 ] >= 0 ) stack.push( near[ 0 ] );

		maxStack = Math.max( maxStack, stack.length );
		steps.push( { kind: 'node', node, left, right, first: leftFirst ? 'left' : 'right', stack: stack.map( ( node ) => node.id ) } );

	}

	return { steps, nodes, triangles: state.triangles, written: steps.reduce( ( sum, step ) => sum + ( step.tests?.filter( ( test ) => test.closer ).length ?? 0 ), 0 ), maxStack, t: state.hit ? state.closest : - 1, hit: state.hit };

}

/**
 * The first hit of a ray through a wide tree, as the loop works now: the four children of a node are tested
 * at once and sorted nearest first, the nearest is entered, and the rest wait in one stack entry.
 * A waiting child is not tested again when it is taken. With `quantized` the boxes are those of 8 bits a side.
 *
 * @returns {{steps: Array<Object>, nodes: number, refetches: number, triangles: number, written: number, maxStack: number, t: number, hit: ?Object}} `nodes` counts the nodes tested and `refetches` the times a node was read again to take a waiting child. A step is { kind: 'node', wide, dist, sorted, stack } with the entry distance of each slot (-1 for a miss) and the slots that were hit, nearest first, or { kind: 'leaf', leaf, wide, slot, tests, closest }.
 */
export function traceWide( root, aRay, { quantized = false } = {} ) {

	const state = { closest: aRay.maxDist, hit: null, triangles: 0 }, steps = [], stack = [];
	let nodes = 0, refetches = 0, maxStack = 0, current = { node: root };

	while ( current !== null ) {

		if ( current.node ) {

			const wide = current.node, boxes = quantized ? quantize( wide ).children : wide.children;
			const dist = boxes.map( ( box ) => hitBox( aRay, box, state.closest ) );
			const sorted = dist.map( ( t, slot ) => [ t, slot ] ).filter( ( [ t ] ) => t >= 0 ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] || a[ 1 ] - b[ 1 ] ).map( ( [ , slot ] ) => slot );

			nodes ++;

			if ( sorted.length > 1 ) stack.push( { wide, slots: sorted.slice( 1 ) } );

			maxStack = Math.max( maxStack, stack.length );
			steps.push( { kind: 'node', wide, dist, sorted, stack: stack.map( ( entry ) => ( { node: entry.wide.id, slots: [ ...entry.slots ] } ) ) } );

			if ( sorted.length > 0 ) {

				current = wide.children[ sorted[ 0 ] ];
				continue;

			}

		} else {

			testLeaf( aRay, current.leaf, state, steps );
			Object.assign( steps.at( - 1 ), { wide: current.wide, slot: current.slot } );

		}

		if ( stack.length === 0 ) break;

		const entry = stack.at( - 1 );

		current = entry.wide.children[ entry.slots.shift() ];
		refetches ++;

		if ( entry.slots.length === 0 ) stack.pop();

	}

	return { steps, nodes, refetches, triangles: state.triangles, written: steps.reduce( ( sum, step ) => sum + ( step.tests?.filter( ( test ) => test.closer ).length ?? 0 ), 0 ), maxStack, t: state.hit ? state.closest : - 1, hit: state.hit };

}

/**
 * Where to draw the nodes of a tree: leaves evenly across `w`, a parent above the middle of its children.
 *
 * @param {Object} root
 * @param {function(Object): Array<Object>} childrenOf
 * @param {{x: number, y: number, w: number, levelH: number}} frame
 * @returns {Map<Object, {x: number, y: number}>}
 */
export function layoutTree( root, childrenOf, { x, y, w, levelH } ) {

	const places = new Map(), leaves = nodesOf( root, childrenOf ).filter( ( node ) => childrenOf( node ).length === 0 ).length;
	let leaf = 0;

	const place = ( node, depth ) => {

		const children = childrenOf( node ).map( ( child ) => place( child, depth + 1 ) );
		const px = children.length === 0 ? x + w * ( leaf ++ + 0.5 ) / leaves : ( children[ 0 ].x + children.at( - 1 ).x ) / 2;

		places.set( node, { x: px, y: y + depth * levelH } );
		return places.get( node );

	};

	place( root, 0 );
	return places;

}

/**
 * Maps a world of `width` by `height` into a rectangle of the frame, y up, keeping its shape.
 *
 * @returns {{scale: number, point: function(Array<number>): Array<number>, box: function(Object, Object=): string, triangle: function(Object, Object=): string}} `box` and `triangle` return SVG.
 */
export function view( x, y, w, h, width = 16, height = 9 ) {

	const scale = Math.min( w / width, h / height ), left = x + ( w - width * scale ) / 2, top = y + ( h - height * scale ) / 2;
	const point = ( [ px, py ] ) => [ left + px * scale, top + ( height - py ) * scale ];

	return {
		scale,
		point,
		box: ( box, opts = {} ) => rect( left + box.min[ 0 ] * scale, top + ( height - box.max[ 1 ] ) * scale, ( box.max[ 0 ] - box.min[ 0 ] ) * scale, ( box.max[ 1 ] - box.min[ 1 ] ) * scale, { stroke: C.dim, sw: 2.5, rx: 3, ...opts } ),
		triangle: ( item, opts = {} ) => polygon( item.points.map( point ), { fill: '#3a424c', stroke: C.dim, sw: 1.5, 'stroke-linejoin': 'round', ...opts } ),
	};

}

// The check: every traversal finds the hit a search of all triangles finds, and quantized boxes hold the real ones.
if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const assert = ( condition, message ) => {

		if ( ! condition ) throw new Error( message );

	};

	const rand = random( 3 ), scene = makeScene( { count: 60 } );

	for ( const targetLeafSize of [ 10, 4, 1 ] ) {

		const root = build( scene, { targetLeafSize } ), wide = collapse( root );

		assert( nodesOf( root ).filter( isLeaf ).reduce( ( sum, leaf ) => sum + leaf.triangles.length, 0 ) === scene.length, 'the leaves hold every triangle once' );
		assert( nodesOf( wide, wideChildren ).flatMap( ( node ) => node.children ).filter( ( child ) => child.leaf ).reduce( ( sum, child ) => sum + child.leaf.triangles.length, 0 ) === scene.length, 'the wide leaves hold every triangle once' );

		for ( const node of nodesOf( wide, wideChildren ) ) {

			assert( node.children.length >= 1 && node.children.length <= 4, 'a wide node has 1 to 4 children' );

			quantize( node ).children.forEach( ( box, i ) => {

				assert( box.qMin.every( ( q ) => q >= 0 && q <= 255 ) && box.qMax.every( ( q ) => q >= 0 && q <= 255 ), 'quantized sides fit in 8 bits' );
				assert( [ 0, 1 ].every( ( axis ) => box.min[ axis ] <= node.children[ i ].min[ axis ] && box.max[ axis ] >= node.children[ i ].max[ axis ] ), 'a quantized box holds the real one' );

			} );

		}

		for ( let i = 0; i < 2000; i ++ ) {

			const angle = rand() * Math.PI * 2, aRay = ray( [ rand() * 16, rand() * 9 ], [ Math.cos( angle ), Math.sin( angle ) ] );
			const brute = Math.min( ...scene.map( ( item ) => hitTriangle( aRay, item ) ).filter( ( t ) => t >= 0 ), Infinity );
			const found = [ traceBinary( root, aRay ), traceBinary( root, aRay, { order: 'distance' } ), traceWide( wide, aRay ), traceWide( wide, aRay, { quantized: true } ) ];

			for ( const result of found ) assert( ( result.t < 0 ? Infinity : result.t ) === brute, `a traversal disagrees with brute force (leaf size ${ targetLeafSize }, ray ${ i })` );

		}

		console.log( `leaf size ${ targetLeafSize }: ${ nodesOf( root ).length } binary nodes, depth ${ depthOf( root ) }; ${ nodesOf( wide, wideChildren ).length } wide nodes, depth ${ depthOf( wide, wideChildren ) }` );

	}

	console.log( 'ok' );

}
