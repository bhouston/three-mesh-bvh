// A ray through a dense mesh, by the old loop: every closer triangle it finds was a full result written.
// Now the loop keeps a distance and a triangle, and the result is written once, after it.

import { build, pointAt, random, ray, traceBinary, triangle, view } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, panel, rect } from '../shared/draw.js';
import { warp } from './_gpu.js';
import { badge, text } from './_leaves.js';

// A dense mesh in section: thin triangles standing in layers, as the sheets of a mesh do where a ray crosses them.
function layers( { seed = 44, count = 90, length = 2.6, tilt = 0.6 } = {} ) {

	const rand = random( seed ), clamp = ( [ x, y ] ) => [ Math.min( 15.9, Math.max( 0.1, x ) ), Math.min( 8.9, Math.max( 0.1, y ) ) ];

	return Array.from( { length: count }, ( _, i ) => {

		const x = 1 + rand() * 11.5, y = 1.2 + rand() * 6.6, angle = Math.PI / 2 + ( rand() - 0.5 ) * tilt, l = length * ( 0.6 + rand() * 0.8 ), w = 0.12 + rand() * 0.2;
		const c = Math.cos( angle ), s = Math.sin( angle );

		return triangle( [ clamp( [ x - c * l, y - s * l ] ), clamp( [ x + c * l, y + s * l ] ), clamp( [ x + s * w + c * l * ( rand() - 0.5 ), y - c * w + s * l * ( rand() - 0.5 ) ] ) ], i );

	} );

}

// A number that a timeline sets, in a color.
const counter = ( x, y, id, fill ) => `<text x="${ x }" y="${ y }" class="mono" font-size="84" font-weight="900"><tspan id="${ id }" fill="${ fill }">0</tspan></text>`;

// A full result, small: a record of a few lines.
const card = ( id, x, y, fill ) => group( id, [
	rect( x, y, 84, 46, { cls: 'face', fill, 'fill-opacity': 0.16, stroke: fill, sw: 2.5, rx: 6 } ),
	[ 0, 1, 2 ].map( ( i ) => line( x + 12, y + 13 + i * 10, x + [ 70, 52, 62 ][ i ], y + 13 + i * 10, { stroke: fill, sw: 3, opacity: 0.7 } ) ),
	group( null, [ line( x + 8, y + 6, x + 76, y + 40, { stroke: C.warn, sw: 3.5 } ), line( x + 76, y + 6, x + 8, y + 40, { stroke: C.warn, sw: 3.5 } ) ], { cls: 'cross' } ),
], { cls: 'card' } );

export default function ( d ) {

	const { tl } = d;

	// the old loop, for one ray: leaves of ten, and the child the ray points at first

	const scene = layers(), root = build( scene, { targetLeafSize: 10 } );
	const aRay = ray( [ 14.53022629097104, 4.212614649441093 ], [ Math.cos( 3.196495005051144 ), Math.sin( 3.196495005051144 ) ] );
	const trace = traceBinary( root, aRay );
	const tests = trace.steps.filter( ( step ) => step.kind === 'leaf' ).flatMap( ( step ) => step.tests.map( ( test, i ) => ( { ...test, leaf: i === 0 ? step.leaf : null } ) ) );
	const written = trace.written;

	// the part of the mesh that the ray crosses, drawn large

	const VX = SAFE.x, VY = 186, VW = 1060, VH = 600, corner = [ 7.4, 1.77 ], span = [ 8.6, 8.6 * VH / VW ];
	const v = view( VX, VY, VW, VH, span[ 0 ], span[ 1 ] ), near = ( [ x, y ] ) => [ x - corner[ 0 ], y - corner[ 1 ] ];
	const point = ( p ) => v.point( near( p ) );
	const from = point( aRay.origin ), end = point( pointAt( aRay, ( aRay.origin[ 0 ] - corner[ 0 ] - 0.15 ) / - aRay.direction[ 0 ] ) );

	d.add( `<clipPath id="window"><rect x="${ VX }" y="${ VY }" width="${ VW }" height="${ VH }" rx="14" /></clipPath>` );
	d.add( group( 'scene', [
		rect( VX, VY, VW, VH, { fill: C.panel, rx: 14 } ),
		scene.map( ( item ) => v.triangle( { points: item.points.map( near ) }, { id: `t${ item.index }`, fill: '#2a313a', stroke: C.faint, sw: 1.5 } ) ),
		group( 'boxes', trace.steps.filter( ( step ) => step.kind === 'leaf' ).map( ( step ) => v.box( { min: near( step.leaf.min ), max: near( step.leaf.max ) }, { id: `box${ step.leaf.id }`, stroke: C.dim, sw: 2, dash: '8 6' } ) ) ),
	], { 'clip-path': 'url(#window)' } ) );

	d.add( group( 'ray', [
		line( from[ 0 ], from[ 1 ], end[ 0 ], end[ 1 ], { stroke: C.bounce, sw: 3, opacity: 0.3 } ),
		`<line id="beam" x1="${ from[ 0 ] }" y1="${ from[ 1 ] }" x2="${ end[ 0 ] }" y2="${ end[ 1 ] }" stroke="${ C.bounce }" stroke-width="6" stroke-linecap="round" />`,
		circle( from[ 0 ], from[ 1 ], 10, { fill: C.bounce } ),
	] ) );
	d.add( `<circle id="closest" cx="${ end[ 0 ] }" cy="${ end[ 1 ] }" r="11" fill="${ C.ink }" stroke="${ C.ground }" stroke-width="3" />` );
	d.add( text( end[ 0 ] + 22, end[ 1 ] - 22, 'closest so far: nothing yet', { id: 'closest-note', size: 26, weight: 700 } ) );

	// the two counts

	const RX = 1200, RW = SAFE.right - RX, perRow = 6;

	d.add( group( 'old', [
		panel( RX, 186, RW, 336, { title: 'before: at every closer hit' } ),
		counter( RX + 28, 330, 'old-count', C.warn ),
		text( RX + 150, 300, 'full results', { size: 30, weight: 700 } ),
		text( RX + 150, 336, 'written', { size: 26, fill: C.dim } ),
		Array.from( { length: written }, ( _, i ) => card( `old-card${ i }`, RX + 28 + ( i % perRow ) * 97, 372 + Math.floor( i / perRow ) * 62, C.warn ) ),
	] ) );
	d.add( text( SAFE.right - 28, 318, `${ written - 1 } thrown away`, { id: 'wasted', size: 30, weight: 700, fill: C.warn, anchor: 'end' } ) );

	d.add( group( 'new', [
		panel( RX, 548, RW, 220, { title: 'after: once, after the loop' } ),
		counter( RX + 28, 690, 'new-count', C.good ),
		text( RX + 100, 660, 'full result', { size: 30, weight: 700 } ),
		text( RX + 100, 696, 'written', { size: 26, fill: C.dim } ),
		card( 'new-card', RX + 300, 646, C.good ),
		group( 'kept', [
			rect( RX + 420, 628, 60, 44, { fill: C.bounce, 'fill-opacity': 0.16, stroke: C.bounce, sw: 2.5, rx: 6 } ),
			text( RX + 450, 659, 't', { size: 26, weight: 700, mono: true, anchor: 'middle' } ),
			rect( RX + 488, 628, 120, 44, { fill: C.dim, 'fill-opacity': 0.16, stroke: C.dim, sw: 2.5, rx: 6 } ),
			text( RX + 548, 659, 'triangle', { size: 22, weight: 700, mono: true, anchor: 'middle' } ),
			text( RX + 608, 708, 'kept in the loop', { size: 24, fill: C.dim, anchor: 'end' } ),
		] ),
	] ) );

	d.add( text( SAFE.x, 852, [ 'the pattern of ', [ 'tinybvh', C.sun ], '\'s wide kernel  ·  Jacco Bikker' ], { id: 'credit', size: 30, fill: C.dim } ) );
	d.add( badge( RX, 806, '+30%', 'closest point queries', { id: 'worth' } ) );

	// what a result costs the warp: one thread writes it, and the others wait for that thread
	d.add( group( 'stall', [
		warp( SAFE.x + 150, 808, 560, 70, { id: 'warp', side: true, steps: 3, idle: ( lane, step ) => step === 1 && lane !== 5 } ),
		text( SAFE.x + 750, 853, 'one builds, the rest wait', { size: 28, weight: 700, fill: C.warn } ),
	] ) );

	// the story

	tl.show( '#scene', 0.2 );
	tl.show( '#ray, #closest', 0.5 );
	tl.show( '#closest-note', 0.8 );
	tl.show( '#boxes rect', d.cue( 'A ray through', 0.3 ), { duration: 0.01 } );
	tl.set( '#boxes rect, .cross, .card', { opacity: 0 }, 0 );

	tl.show( '#old', d.cue( 'built the full result' ), { x: 24 } );
	tl.show( '#new', d.cue( 'A ray through', - 0.4 ), { x: 24 } );
	tl.set( '#new-card', { opacity: 0 }, 0 );

	// every triangle the loop tests, in its order: a closer one moves the closest hit, and was a result written

	const start = d.cue( 'A ray through', 0.4 ), finish = d.cue( "That's a dozen", - 0.3 ), each = ( finish - start ) / tests.length;
	let count = 0, last = null;

	tl.hide( '#closest-note', start );

	tests.forEach( ( test, i ) => {

		const at = start + i * each, id = `#t${ test.triangle.index }`;

		if ( test.leaf ) tl.to( `#box${ test.leaf.id }`, { opacity: 1, duration: 0.15 }, at );

		if ( ! test.closer ) {

			tl.to( id, { keyframes: [ { stroke: C.ink, fill: '#4a535e' }, { stroke: C.faint, fill: '#262c34' } ], duration: each * 1.6 }, at );
			return;

		}

		const hit = point( pointAt( aRay, test.t ) );

		tl.to( '#beam', { attr: { x2: hit[ 0 ], y2: hit[ 1 ] }, duration: each * 0.7 }, at );
		tl.to( '#closest', { attr: { cx: hit[ 0 ], cy: hit[ 1 ] }, duration: each * 0.7 }, at );
		tl.to( id, { fill: C.sun, stroke: C.sun, duration: 0.12 }, at );
		if ( last ) tl.to( last, { fill: '#4a2f2c', stroke: C.warn, duration: 0.2 }, at );

		tl.set( '#old-count', { textContent: ++ count }, at );
		tl.to( `#old-card${ count - 1 }`, { opacity: 1, duration: 0.15 }, at );

		last = id;

	} );

	tl.to( last, { fill: C.good, stroke: C.good, duration: 0.3 }, finish );
	tl.set( '#new-count', { textContent: 1 }, finish );
	tl.to( '#new-card', { opacity: 1, duration: 0.3 }, finish );
	tl.pulse( '#new-count', finish, { amount: 1.3 } );

	tl.pulse( '#old-count', d.cue( "That's a dozen", 0.2 ), { amount: 1.25 } );
	tl.show( '#wasted', d.cue( 'eleven of them' ), { x: 20 } );
	tl.to( Array.from( { length: written - 1 }, ( _, i ) => `#old-card${ i } .cross` ).join( ', ' ), { opacity: 1, duration: 0.2, stagger: 0.05 }, d.cue( 'eleven of them' ) );
	tl.to( Array.from( { length: written - 1 }, ( _, i ) => `#old-card${ i } .face` ).join( ', ' ), { opacity: 0.35, duration: 0.2, stagger: 0.05 }, d.cue( 'eleven of them' ) );

	tl.show( '#stall', d.cue( 'And while one thread', - 0.1 ), { y: 12 } );
	tl.show( '#warp-grid .step', d.cue( 'And while one thread', 0.1 ), { stagger: 0.3, duration: 0.25 } );
	tl.pulse( '#warp-grid .idle', d.cue( 'the rest of its warp', 0.2 ), { amount: 1.2 } );
	tl.hide( '#stall', d.cue( 'This pattern', - 0.3 ) );

	tl.show( '#credit', d.cue( 'tinybvh' ), { y: 12 } );
	tl.pulse( '#kept', d.cue( 'a distance and a primitive' ), { amount: 1.08 } );
	tl.show( '#worth', d.cue( '30 percent', - 0.2 ), { y: 12 } );

}
