// Closest point now: the point is moved into the space of the object once, and the squared gap to a box is
// weighted per axis by the diagonal of the Gram matrix, which is exact without shear and a lower bound with it.

import { C, SAFE, circle, group, line, path, polygon, rect } from '../shared/draw.js';
import { check, chip, formula, makeInstance, meshOf, text } from './_end.js';
import { INSTANCE, QUERY } from './closest-1.js';

export default function ( d ) {

	const { tl } = d, k = C.kids;

	d.add( text( SAFE.x, 230, [ 'Now: ', [ 'move the point, once', C.good ]], { id: 'head', size: 52, weight: 900 } ) );
	d.add( chip( SAFE.right - 250, 186, 250, 56, 'from Embree', { id: 'credit', color: C.violet, size: 28 } ) );

	// the instance of closest-1, in the world, and the same mesh in its own space

	const shrink = 0.8, was = makeInstance( INSTANCE );
	const world = makeInstance( { ...INSTANCE, cx: 500, cy: 560, sx: INSTANCE.sx * shrink, sy: INSTANCE.sy * shrink } );
	const q = world.world( was.local( QUERY ) ), ql = was.local( QUERY );
	const U = 84, own = makeInstance( { ...INSTANCE, angle: 0, sx: U, sy: U, cx: 1440, cy: 0 } );

	// the object panel holds the mesh and the point below it
	const top = 318, shift = top - own.world( [ 0, world.root.max[ 1 ] ] )[ 1 ];
	const local = ( p ) => [ own.world( p )[ 0 ], own.world( p )[ 1 ] + shift ];
	const p = local( ql );

	const grid = ( map, opts ) => [
		[ 0, 1, 2, 3, 4, 5, 6 ].map( ( x ) => line( ...map( [ x, - 1 ] ), ...map( [ x, 5 ] ), opts ) ),
		[ - 1, 0, 1, 2, 3, 4, 5 ].map( ( y ) => line( ...map( [ 0, y ] ), ...map( [ 6, y ] ), opts ) ),
	];

	// one cell of the grid, with its x side in amber and its y side in cyan
	const cell = ( map, id, a, b ) => group( id, [
		polygon( [[ 2, 0 ], [ 3, 0 ], [ 3, 1 ], [ 2, 1 ]].map( map ), { fill: C.ink, 'fill-opacity': 0.08, stroke: 'none' } ),
		line( ...map( [ 2, 0 ] ), ...map( [ 3, 0 ] ), { stroke: C.sun, sw: 6 } ),
		line( ...map( [ 2, 0 ] ), ...map( [ 2, 1 ] ), { stroke: C.bounce, sw: 6 } ),
		text( ...a, { size: 34, weight: 900, fill: C.sun, anchor: 'middle', mono: true } ),
		text( ...b, { size: 34, weight: 900, fill: C.bounce, anchor: 'middle', mono: true } ),
	], { opacity: 0 } );

	const at = ( map, point, dx, dy ) => [ map( point )[ 0 ] + dx, map( point )[ 1 ] + dy ];

	d.add( group( 'world', [
		text( SAFE.x, 290, 'world space', { size: 30, weight: 700, fill: C.dim } ),
		group( 'world-grid', grid( world.world, { stroke: C.edge, sw: 2 } ), { opacity: 0 } ),
		meshOf( world ),
		world.kids.map( ( kid, i ) => polygon( world.corners( kid ), { fill: k[ i ], 'fill-opacity': 0.1, stroke: k[ i ], sw: 3.5, 'stroke-linejoin': 'round' } ) ),
		cell( world.world, 'world-cell', [ ...at( world.world, [ 2.5, 0 ], 14, 44 ), '2' ], [ ...at( world.world, [ 2, 0.5 ], - 26, 2 ), '1' ] ),
		circle( q[ 0 ], q[ 1 ], 13, { fill: C.bounce, stroke: C.ground, sw: 4 } ),
	] ) );

	// the nearest box of the point in object space, and the gap to it on each axis

	const gaps = own.kids.map( ( kid ) => [ 0, 1 ].map( ( axis ) => Math.max( kid.min[ axis ] - ql[ axis ], 0, ql[ axis ] - kid.max[ axis ] ) ) );
	const dist = gaps.map( ( [ gx, gy ] ) => INSTANCE.sx ** 2 * gx * gx + INSTANCE.sy ** 2 * gy * gy ), near = dist.indexOf( Math.min( ...dist ) );
	const corner = [ 0, 1 ].map( ( axis ) => Math.max( own.kids[ near ].min[ axis ], Math.min( own.kids[ near ].max[ axis ], ql[ axis ] ) ) );
	const elbow = local( [ corner[ 0 ], ql[ 1 ] ] ), end = local( corner );

	d.add( group( 'object', [
		text( 1824, 290, 'object space', { size: 30, weight: 700, fill: C.good, anchor: 'end' } ),
		group( 'object-grid', grid( local, { stroke: C.edge, sw: 2 } ), { opacity: 0 } ),
		own.tris.map( ( item ) => polygon( item.points.map( local ), { fill: '#3a424c', stroke: C.dim, sw: 1.5, 'stroke-linejoin': 'round' } ) ),
		own.kids.map( ( kid, i ) => polygon( [[ kid.min[ 0 ], kid.min[ 1 ] ], [ kid.max[ 0 ], kid.min[ 1 ] ], [ kid.max[ 0 ], kid.max[ 1 ] ], [ kid.min[ 0 ], kid.max[ 1 ] ]].map( local ), { fill: k[ i ], 'fill-opacity': 0.1, stroke: k[ i ], sw: 3.5, 'stroke-linejoin': 'round' } ) ),
		cell( local, 'object-cell', [ ...at( local, [ 2.5, 0 ], 0, 42 ), '1' ], [ ...at( local, [ 2, 0.5 ], - 24, 12 ), '1' ] ),
		group( 'legs', [
			line( p[ 0 ], p[ 1 ], elbow[ 0 ], elbow[ 1 ], { stroke: C.sun, sw: 6 } ),
			line( elbow[ 0 ], elbow[ 1 ], end[ 0 ], end[ 1 ], { stroke: C.bounce, sw: 6 } ),
			formula( ( p[ 0 ] + elbow[ 0 ] ) / 2, p[ 1 ] + 46, [ { t: 'Δx', italic: true } ], { size: 34, fill: C.sun, anchor: 'middle', weight: 700 } ),
			formula( elbow[ 0 ] + 18, ( elbow[ 1 ] + end[ 1 ] ) / 2 + 12, [ { t: 'Δy', italic: true } ], { size: 34, fill: C.bounce, weight: 700 } ),
		], { opacity: 0 } ),
		group( 'moved', [
			circle( p[ 0 ], p[ 1 ], 13, { fill: C.bounce, stroke: C.ground, sw: 4 } ),
		] ),
	] ) );

	// the one transform that carries the point over

	const bend = `M ${ q[ 0 ] + 22 } ${ q[ 1 ] + 6 } C ${ q[ 0 ] + 240 } ${ q[ 1 ] + 90 }, ${ p[ 0 ] - 260 } ${ p[ 1 ] + 70 }, ${ p[ 0 ] - 26 } ${ p[ 1 ] + 4 }`;

	d.add( group( 'carry', [
		path( bend, { id: 'carry-line', stroke: C.good, sw: 5, draw: true } ),
		polygon( [[ p[ 0 ] - 20, p[ 1 ] + 2 ], [ p[ 0 ] - 44, p[ 1 ] - 4 ], [ p[ 0 ] - 38, p[ 1 ] + 20 ]], { id: 'carry-tip', fill: C.good } ),
		text( ( q[ 0 ] + p[ 0 ] ) / 2, ( q[ 1 ] + p[ 1 ] ) / 2 - 8, 'one transform', { id: 'carry-note', size: 30, weight: 700, fill: C.good, anchor: 'middle' } ),
	] ) );

	// the weights: the diagonal of the Gram matrix

	const mx = 130, my = 300, cw = 112, ch = 76, axes = [ 'x', 'y', 'z' ], tint = [ C.sun, C.bounce, C.violet ];
	const bracket = ( x, side ) => path( `M ${ x + side * 16 } ${ my - 10 } L ${ x } ${ my - 10 } L ${ x } ${ my + ch * 3 + 10 } L ${ x + side * 16 } ${ my + ch * 3 + 10 }`, { stroke: C.ink, sw: 4 } );

	d.add( group( 'gram', [
		bracket( mx - 14, 1 ), bracket( mx + cw * 3 + 14, - 1 ),
		axes.flatMap( ( row, i ) => axes.map( ( col, j ) => i === j
			? group( null, [
				rect( mx + j * cw + 8, my + i * ch + 8, cw - 16, ch - 16, { fill: tint[ i ], 'fill-opacity': 0.16, stroke: tint[ i ], sw: 3, rx: 10 } ),
				formula( mx + j * cw + cw / 2, my + i * ch + ch / 2 + 10, [ { t: 'm', sub: row, italic: true } ], { size: 40, anchor: 'middle', weight: 700, fill: tint[ i ] } ),
			], { cls: 'diag' } )
			: group( null, [
				rect( mx + j * cw + 8, my + i * ch + 8, cw - 16, ch - 16, { cls: 'off-box', fill: C.warn, 'fill-opacity': 0.14, stroke: C.warn, sw: 2.5, rx: 10, opacity: 0 } ),
				formula( mx + j * cw + cw / 2, my + i * ch + ch / 2 + 9, [ { t: [ row, col ].sort().join( '' ), italic: true } ], { size: 28, anchor: 'middle', fill: C.faint, cls: 'off-text' } ),
			], { cls: 'off' } ) ) ),
		group( 'gram-name', [
			formula( mx + cw * 3 + 50, my + 100, [ { t: 'M', sup: 'T', italic: true }, { t: 'M', italic: true } ], { size: 52, weight: 700 } ),
			text( mx + cw * 3 + 50, my + 146, 'Gram matrix', { size: 28, fill: C.dim } ),
			text( mx + cw * 3 + 50, my + 184, 'of the object’s matrix', { size: 24, fill: C.dim } ),
		] ),
	] ) );

	d.add( formula( SAFE.x, 632, [
		{ t: 'd', sup: '2', italic: true }, ' ≥ ',
		{ t: 'm', sub: 'x', italic: true, fill: C.sun, weight: 700 }, { t: ' Δx', sup: '2', italic: true, fill: C.sun }, ' + ',
		{ t: 'm', sub: 'y', italic: true, fill: C.bounce, weight: 700 }, { t: ' Δy', sup: '2', italic: true, fill: C.bounce }, ' + ',
		{ t: 'm', sub: 'z', italic: true, fill: C.violet, weight: 700 }, { t: ' Δz', sup: '2', italic: true, fill: C.violet },
	], { id: 'bound', size: 60 } ) );

	d.add( formula( SAFE.x, 730, [ 'stretched 2× along x:   ', { t: 'm', sub: 'x', italic: true, fill: C.sun, weight: 700 }, { t: ' = 2', sup: '2', fill: C.sun }, { t: ' = 4', fill: C.sun } ], { id: 'here', size: 36, fill: C.dim } ) );

	// what it is exact for, and what shear does to it

	const kinds = [
		[ 'rotation', ( x, y ) => polygon( [[ - 26, - 26 ], [ 26, - 26 ], [ 26, 26 ], [ - 26, 26 ]].map( ( [ a, b ] ) => [ x + a * 0.9 - b * 0.42, y + a * 0.42 + b * 0.9 ] ), { fill: C.good, 'fill-opacity': 0.16, stroke: C.good, sw: 3.5, 'stroke-linejoin': 'round' } ) ],
		[ 'scaling', ( x, y ) => rect( x - 44, y - 20, 88, 40, { fill: C.good, 'fill-opacity': 0.16, stroke: C.good, sw: 3.5 } ) ],
		[ 'mirroring', ( x, y ) => [ polygon( [[ x - 8, y + 26 ], [ x - 8, y - 26 ], [ x - 44, y + 26 ]], { fill: 'none', stroke: C.dim, sw: 3, dash: '6 6', 'stroke-linejoin': 'round' } ), polygon( [[ x + 8, y + 26 ], [ x + 8, y - 26 ], [ x + 44, y + 26 ]], { fill: C.good, 'fill-opacity': 0.16, stroke: C.good, sw: 3.5, 'stroke-linejoin': 'round' } ) ] ],
		[ 'shear', ( x, y ) => polygon( [[ x - 44, y + 26 ], [ x + 14, y + 26 ], [ x + 44, y - 26 ], [ x - 14, y - 26 ]], { fill: C.warn, 'fill-opacity': 0.16, stroke: C.warn, sw: 3.5, 'stroke-linejoin': 'round' } ) ],
	];

	const kindX = ( i ) => SAFE.x + 80 + i * 190 + ( i === 3 ? 40 : 0 ), kindY = 714;

	d.add( group( 'kinds', kinds.map( ( [ name, draw ], i ) => group( `kind-${ i }`, [
		rect( kindX( i ) - 34, kindY - 34, 68, 68, { stroke: C.faint, sw: 2, dash: '5 6' } ),
		draw( kindX( i ), kindY ),
		i < 3 ? check( kindX( i ) - name.length * 7 - 22, kindY + 68, 20 ) : '',
		text( kindX( i ) + ( i < 3 ? 10 : 0 ), kindY + 76, name, { size: 26, anchor: 'middle', fill: i === 3 ? C.warn : C.ink } ),
	] ) ) ) );

	d.add( group( 'lower', [
		text( kindX( 3 ) + 70, kindY - 4, 'weights lowered', { size: 30, weight: 700, fill: C.warn } ),
		text( kindX( 3 ) + 70, kindY + 32, 'a safe lower bound', { size: 26, fill: C.dim } ),
	] ) );
	d.add( group( 'never', [
		rect( SAFE.x, 812, 620, 72, { fill: C.good, 'fill-opacity': 0.14, stroke: C.good, sw: 3, rx: 14 } ),
		check( SAFE.x + 44, 850, 28 ),
		text( SAFE.x + 80, 860, 'Never skips a node it needs', { size: 34, weight: 700 } ),
	] ) );

	// the timeline

	const weigh = d.cue( 'So we weight' );

	tl.show( '#head', 0.3, { x: - 24 } );
	tl.show( '#credit', d.cue( 'Embree', 0.1 ), { x: 24 } );

	tl.show( '#object', d.cue( 'Move the query point', 0.3 ) );
	tl.show( '#moved', d.cue( 'Move the query point', 1.1 ), { scale: 0.3 } );
	tl.show( '#carry-note', d.cue( 'once', - 0.1 ) );
	tl.draw( '#carry-line', d.cue( 'Move the query point', 0.5 ), { duration: 0.7 } );
	tl.show( '#carry-tip', d.cue( 'Move the query point', 1.1 ), { duration: 0.2 } );

	tl.to( '#world-grid, #object-grid', { opacity: 1, duration: 0.5 }, d.cue( 'But then distances' ) );
	tl.hide( '#carry', d.cue( 'But then distances' ) );
	tl.to( '#object-cell', { opacity: 1, duration: 0.4 }, d.cue( 'a unit in local space' ) );
	tl.to( '#world-cell', { opacity: 1, duration: 0.4 }, d.cue( 'a unit in world space' ) );

	tl.hide( '#world', weigh - 0.4 );
	tl.to( '#object-cell', { opacity: 0, duration: 0.3 }, weigh - 0.4 );
	tl.to( '#legs', { opacity: 1, duration: 0.4 }, weigh );
	tl.show( '#bound', d.cue( 'squared gap', - 0.2 ), { y: 16 } );
	tl.show( '#gram', d.cue( 'diagonal entry', - 0.3 ) );
	tl.show( '#here', d.cue( 'diagonal entry', 0.5 ), { y: 12 } );
	tl.hide( '#here', d.cue( 'exact for', - 0.4 ) );
	tl.pulse( '#gram .diag', d.cue( 'diagonal entry', 0.2 ), { amount: 1.14 } );

	tl.show( '#kind-0, #kind-1, #kind-2', d.cue( 'rotation, scaling' ), { stagger: 0.45, y: 14 } );
	tl.show( '#kind-3', d.cue( 'Under shear' ), { y: 14 } );
	tl.to( '#gram .off-box', { opacity: 1, duration: 0.4, stagger: 0.04 }, d.cue( 'the cross terms' ) );
	tl.to( '#gram .off-text', { fill: C.warn, duration: 0.4 }, d.cue( 'the cross terms' ) );
	tl.show( '#lower', d.cue( 'the weights are lowered' ), { x: 24 } );
	tl.show( '#never', d.cue( 'but you never skip' ), { y: 16 } );

}
