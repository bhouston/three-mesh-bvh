// A BVH twice over: the boxes around real triangles and the tree they make. A ray that misses a box skips
// its whole subtree. Then the two levels: a top tree over objects that all point at one bottom tree.

import { build, hitBox, isLeaf, layoutTree, nodesOf, pointAt, ray, traceBinary, view } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, path, polygon, rect, text } from '../shared/draw.js';
import { fittedScene } from './_intro.js';

const childrenOf = ( node ) => isLeaf( node ) ? [] : [ node.left, node.right ];

// A tree as edges and nodes. `look( node )` gives the stroke and the classes of a node and of the edge above it.
function drawTree( root, frame, look, { w = 52, h = 30 } = {} ) {

	const places = layoutTree( root, childrenOf, frame ), nodes = nodesOf( root );

	return {
		places,
		edges: nodes.filter( ( node ) => node.parent ).map( ( node ) => line( places.get( node.parent ).x, places.get( node.parent ).y, places.get( node ).x, places.get( node ).y, { stroke: C.edge, sw: 3, cls: look( node ).cls } ) ),
		nodes: nodes.map( ( node ) => rect( places.get( node ).x - w / 2, places.get( node ).y - h / 2, w, h, { fill: C.panel, sw: 3, rx: 7, ...look( node ) } ) ),
	};

}

// The triangles of a leaf, small, in a row under it.
const leafTriangles = ( { x, y }, count, opts ) => Array.from( { length: count }, ( _, i ) => {

	const cx = x + ( i - ( count - 1 ) / 2 ) * 22;
	return polygon( [[ cx - 8, y + 44 ], [ cx + 8, y + 44 ], [ cx, y + 29 ]], { fill: C.sun, 'fill-opacity': 0.35, stroke: C.sun, sw: 2, 'stroke-linejoin': 'round', ...opts } );

} );

export default function ( d ) {

	const { tl } = d;

	// one level: boxes on the left, the tree on the right

	const { scene, width, height } = fittedScene( { seed: 3, count: 12, width: 12, height: 9, size: 0.7 } );
	const root = build( scene, { targetLeafSize: 2 } ), nodes = nodesOf( root ), depth = Math.max( ...nodes.map( ( node ) => node.depth ) );
	const v = view( SAFE.x, 250, 760, 640, width, height );

	// the ray misses the box of one child of the root, `missed`, and finds its hit in the other

	const tries = [];

	for ( const missed of [ root.left, root.right ] ) for ( let i = 1; i < 40; i ++ ) for ( let j = 1; j < 40; j ++ ) {

		// from the bottom edge of the scene to its top edge, or back
		const low = [ width * i / 40, 0.05 ], high = [ width * j / 40, height - 0.05 ];

		for ( const [ from, to ] of [[ low, high ], [ high, low ]] ) {

			const aRay = ray( from, [ to[ 0 ] - from[ 0 ], to[ 1 ] - from[ 1 ] ] ), found = traceBinary( root, aRay );
			const clear = Math.min( ...[ missed.min, missed.max, [ missed.min[ 0 ], missed.max[ 1 ] ], [ missed.max[ 0 ], missed.min[ 1 ] ]].map( ( [ x, y ] ) => Math.abs( ( x - from[ 0 ] ) * aRay.direction[ 1 ] - ( y - from[ 1 ] ) * aRay.direction[ 0 ] ) / Math.hypot( ...aRay.direction ) ) );

			// the best is a long ray that passes the box at a distance one can see
			if ( found.hit && hitBox( aRay, missed ) < 0 ) tries.push( { missed, aRay, found, score: Math.min( clear, 0.6 ) * 10 + nodesOf( missed ).length + found.t * Math.hypot( ...aRay.direction ) } );

		}

	}

	const { missed, aRay, found } = tries.sort( ( a, b ) => b.score - a.score )[ 0 ];
	const inside = new Set( nodesOf( missed ) ), skipped = nodesOf( missed ).filter( isLeaf ).flatMap( ( leaf ) => leaf.triangles );
	const tone = ( node ) => isLeaf( node ) ? C.sun : [ C.ink, C.ink, C.dim, C.dim, C.faint ][ node.depth ];
	const cls = ( node, more = '' ) => `${ inside.has( node ) ? 'in' : 'out' } ${ more }`.trim();

	d.add( group( 'head', [
		text( SAFE.x, 216, 'BVH', { size: 52, weight: 900 } ),
		text( SAFE.x + 132, 214, [[ 'bounding volume hierarchy', C.dim ]], { size: 30 } ),
	] ) );

	const tree = drawTree( root, { x: 900, y: 290, w: SAFE.right - 900, levelH: 150 }, ( node ) => ( { stroke: tone( node ), cls: cls( node, isLeaf( node ) ? 'leaf' : '' ) } ) );
	const at = ( node ) => tree.places.get( node );

	// what is under the box that the ray will miss, tinted in both pictures

	const under = nodesOf( missed ).map( at ), ux = Math.min( ...under.map( ( p ) => p.x ) ) - 50, uw = Math.max( ...under.map( ( p ) => p.x ) ) + 50 - ux, uy = at( missed ).y - 38, uh = Math.max( ...under.map( ( p ) => p.y ) ) + 62 - uy;

	d.add( group( 'one', [
		group( 'under', [ v.box( missed, { fill: C.sun, 'fill-opacity': 0.12, stroke: 'none' } ), rect( ux, uy, uw, uh, { fill: C.sun, 'fill-opacity': 0.12, rx: 18 } ) ] ),
		group( 'gone', [ v.box( missed, { fill: C.warn, 'fill-opacity': 0.1, stroke: 'none' } ), rect( ux, uy, uw, uh, { fill: C.warn, 'fill-opacity': 0.1, rx: 18 } ) ] ),
		group( 'tris', scene.map( ( item ) => v.triangle( item, { cls: skipped.includes( item ) ? 'in' : 'out' } ) ) ),
		group( 'lit', scene.map( ( item ) => v.triangle( item, { fill: C.sun, 'fill-opacity': 0.3, stroke: C.sun, sw: 2 } ) ) ),
		Array.from( { length: depth + 1 }, ( _, level ) => group( null, [
			nodes.filter( ( node ) => node.depth === level ).map( ( node ) => v.box( node, { stroke: tone( node ), sw: isLeaf( node ) ? 2.5 : 5 - level, cls: cls( node, isLeaf( node ) ? 'leaf' : '' ) } ) ),
			tree.edges.filter( ( _, i ) => nodes.filter( ( node ) => node.parent )[ i ].depth === level ),
			tree.nodes.filter( ( _, i ) => nodes[ i ].depth === level ),
		], { cls: 'level' } ) ),
		group( 'held', nodes.filter( isLeaf ).map( ( leaf ) => leafTriangles( at( leaf ), leaf.triangles.length ) ) ),
		group( 'miss', [
			v.box( missed, { stroke: C.warn, sw: 5 } ),
			rect( at( missed ).x - 26, at( missed ).y - 15, 52, 30, { fill: C.panel, stroke: C.warn, sw: 4, rx: 7 } ),
			text( at( missed ).x + ( at( missed ).x > at( root ).x ? 44 : - 44 ), at( missed ).y + 9, [[ 'miss', C.warn ]], { size: 28, weight: 700, anchor: at( missed ).x > at( root ).x ? 'start' : 'end' } ),
		] ),
		text( ux + uw / 2, uy + uh + 40, [[ `${ skipped.length } triangles skipped`, C.warn ]], { id: 'skip-note', size: 28, weight: 700, anchor: 'middle' } ),
		group( 'leaf-note', [
			rect( SAFE.right - 156, 846, 52, 30, { fill: C.panel, stroke: C.sun, sw: 3, rx: 7 } ),
			text( SAFE.right, 874, [[ 'leaf', C.sun ]], { size: 40, weight: 900, anchor: 'end' } ),
		] ),
		group( 'ray', [
			line( ...v.point( aRay.origin ), ...v.point( pointAt( aRay, found.t ) ), { id: 'ray-line', stroke: C.bounce, sw: 5, draw: true } ),
			circle( ...v.point( aRay.origin ), 10, { fill: C.bounce, stroke: C.ground, sw: 3 } ),
			circle( ...v.point( pointAt( aRay, found.t ) ), 9, { id: 'ray-hit', fill: C.bounce, stroke: C.ground, sw: 3 } ),
		] ),
	] ) );

	tl.show( '#tris', 0.2 );
	tl.show( '#head', d.cue( 'A BVH', 0.2 ), { x: - 24 } );
	tl.show( '#one .level', d.cue( 'tree of boxes', - 0.2 ), { duration: 0.35, stagger: 0.3 } );

	tl.show( '#under', d.cue( 'encloses everything' ), { duration: 0.4 } );

	const miss = d.cue( 'if a ray misses', 0.1 );

	tl.show( '#ray', miss, { duration: 0.2 } );
	tl.draw( '#ray-line', miss, { duration: 0.8, ease: 'power1.in' } );
	tl.show( '#ray-hit', miss + 0.8, { duration: 0.15, scale: 0.3 } );
	tl.show( '#miss', d.cue( 'misses the box', 0.25 ), { duration: 0.25 } );
	tl.hide( '#under', d.cue( 'misses the box', 0.25 ) );

	const skip = d.cue( 'skip everything inside' );

	tl.show( '#gone', skip, { duration: 0.3 } );
	tl.to( '#one .in', { opacity: 0.2, duration: 0.5 }, skip );
	tl.show( '#skip-note', skip + 0.2 );

	// back to the whole tree, for its leaves

	const bottom = d.cue( 'The nodes at the bottom', - 0.2 );

	tl.hide( '#ray, #miss, #gone, #skip-note', bottom );
	tl.to( '#one .in', { opacity: 1, duration: 0.4 }, bottom );
	tl.to( '#one .out:not(.leaf), #one .in:not(.leaf)', { opacity: 0.35, duration: 0.4 }, d.cue( 'the leaves', - 0.2 ) );
	tl.show( '#leaf-note', d.cue( 'the leaves' ), { x: 24 } );
	tl.show( '#held, #lit', d.cue( 'hold the actual triangles' ), { duration: 0.4 } );

	// two levels: three objects that are one mesh, a top tree over them, and the one bottom tree of the mesh

	const two = d.cue( 'three-mesh-bvh uses', 0.1 );

	tl.hide( '#one, #head', two, { duration: 0.35 } );

	const mesh = fittedScene( { seed: 9, count: 7, width: 5, height: 3.4, size: 0.62 } ), meshRoot = build( mesh.scene, { targetLeafSize: 2 } );

	// where an object is: the middle of its mesh in the frame, a turn in degrees and pixels per unit
	const objects = [ { x: 290, y: 400, turn: - 24, scale: 62 }, { x: 640, y: 560, turn: 38, scale: 46 }, { x: 330, y: 730, turn: 8, scale: 54 } ].map( ( object, index ) => {

		const cos = Math.cos( object.turn * Math.PI / 180 ), sin = Math.sin( object.turn * Math.PI / 180 );
		const place = ( [ px, py ] ) => {

			const lx = ( px - mesh.width / 2 ) * object.scale, ly = - ( py - mesh.height / 2 ) * object.scale;
			return [ object.x + lx * cos - ly * sin, object.y + lx * sin + ly * cos ];

		};

		const corners = ( box ) => [ box.min, [ box.max[ 0 ], box.min[ 1 ] ], box.max, [ box.min[ 0 ], box.max[ 1 ] ]].map( place );
		const hull = corners( meshRoot ), xs = hull.map( ( p ) => p[ 0 ] ), ys = hull.map( ( p ) => p[ 1 ] );
		const min = [ Math.min( ...xs ), Math.min( ...ys ) ], max = [ Math.max( ...xs ), Math.max( ...ys ) ];

		return { index, place, corners, min, max, center: [ ( min[ 0 ] + max[ 0 ] ) / 2, ( min[ 1 ] + max[ 1 ] ) / 2 ] };

	} );

	// the top tree is built over the boxes of the objects: a leaf of it is one object
	const top = build( objects, { triangleCost: 100 } ), padded = ( box, by, opts ) => rect( box.min[ 0 ] - by, box.min[ 1 ] - by, box.max[ 0 ] - box.min[ 0 ] + by * 2, box.max[ 1 ] - box.min[ 1 ] + by * 2, opts );

	const tx = 1180, topTree = drawTree( top, { x: tx, y: 300, w: SAFE.right - tx, levelH: 92 }, ( node ) => ( { stroke: C.bounce, fill: isLeaf( node ) ? '#18343b' : C.panel } ), { w: 60, h: 34 } );
	const lowTree = drawTree( meshRoot, { x: tx, y: 640, w: SAFE.right - tx, levelH: 82 }, () => ( { stroke: C.sun } ) );
	const lowRoot = lowTree.places.get( meshRoot );

	d.add( group( 'two', [
		group( 'objects', objects.map( ( object ) => group( null, [
			nodesOf( meshRoot ).filter( ( node ) => node.depth > 0 ).map( ( node ) => polygon( object.corners( node ), { fill: 'none', stroke: C.sun, sw: 1.5, opacity: 0.55, 'stroke-linejoin': 'round' } ) ),
			polygon( object.corners( meshRoot ), { fill: C.sun, 'fill-opacity': 0.07, stroke: C.sun, sw: 2.5, 'stroke-linejoin': 'round' } ),
			mesh.scene.map( ( item ) => polygon( item.points.map( object.place ), { fill: '#3a424c', stroke: C.dim, sw: 1.5, 'stroke-linejoin': 'round' } ) ),
		], { cls: 'object' } ) ) ),
		group( 'top', [
			nodesOf( top ).filter( ( node ) => ! isLeaf( node ) ).map( ( node ) => padded( node, 24 - node.depth * 12, { stroke: C.bounce, sw: 2.5, rx: 6, opacity: 0.7 } ) ),
			objects.map( ( object ) => padded( object, 0, { stroke: C.bounce, sw: 4, rx: 4 } ) ),
			topTree.edges, topTree.nodes,
			text( 960, 300, [[ 'top tree', C.bounce ]], { size: 44, weight: 900 } ),
			text( 960, 344, [[ 'over objects', C.dim ]], { size: 28 } ),
		] ),
		group( 'low', [
			lowTree.edges, lowTree.nodes,
			nodesOf( meshRoot ).filter( isLeaf ).map( ( leaf ) => leafTriangles( lowTree.places.get( leaf ), leaf.triangles.length ) ),
			text( 960, 650, [[ 'bottom tree', C.sun ]], { size: 44, weight: 900 } ),
			text( 960, 694, [[ 'one per mesh', C.dim ]], { size: 28 } ),
		] ),
		group( 'share', nodesOf( top ).filter( isLeaf ).map( ( leaf ) => {

			const from = topTree.places.get( leaf );
			return path( `M ${ from.x } ${ from.y + 17 } C ${ from.x } ${ from.y + 110 } ${ lowRoot.x } ${ lowRoot.y - 110 } ${ lowRoot.x } ${ lowRoot.y - 19 }`, { stroke: C.sun, sw: 3.5, cls: 'ref', draw: true } );

		} ) ),
	] ) );

	tl.show( '#two .object', two + 0.3, { duration: 0.4, stagger: 0.15, scale: 0.85 } );
	tl.show( '#top', d.cue( 'a top tree', - 0.1 ), { duration: 0.4 } );
	tl.show( '#low', d.cue( 'a bottom tree', - 0.1 ), { duration: 0.4, y: 20 } );
	tl.draw( '#share .ref', d.cue( 'so instances share', - 0.2 ), { duration: 0.6, stagger: 0.12 } );
	tl.pulse( '#low', d.cue( 'so instances share', 0.6 ), { amount: 1.04 } );

}
