// How a triangle is read. Before: three indices, then three vertices from three other places, which wait for them.
// With inlineTriangles: one record of 48 bytes, in the order of the leaves, with the edges already subtracted.

import { C, SAFE, arrow, circle, group, line, polygon, rect, strip } from '../shared/draw.js';
import { thread } from './_gpu.js';
import { badge, text } from './_leaves.js';

export default function ( d ) {

	const { tl } = d;
	const X = 330, W = SAFE.right - X; // the rows of memory, right of their names

	// ---- before: an index buffer and a vertex buffer

	const cells = ( y, count, marked, fill, names ) => {

		const w = W / count;

		return {
			at: ( i ) => X + ( i + 0.5 ) * w,
			rest: Array.from( { length: count }, ( _, i ) => marked.includes( i ) ? '' : rect( X + i * w + 2, y, w - 4, 46, { fill: C.panel, stroke: C.edge, sw: 2, rx: 4 } ) ),
			marked: marked.map( ( i, j ) => group( null, [
				rect( X + i * w + 2, y, w - 4, 46, { fill, 'fill-opacity': 0.22, stroke: fill, sw: 2.5, rx: 4 } ),
				text( X + ( i + 0.5 ) * w, y + 31, names[ j ], { size: 24, weight: 700, mono: true, anchor: 'middle' } ),
			], { cls: 'mark' } ) ),
		};

	};

	const IY = 250, VY = 384;
	const indices = cells( IY, 28, [ 11, 12, 13 ], C.sun, [ 'i0', 'i1', 'i2' ] );
	const vertices = cells( VY, 20, [ 2, 17, 9 ], C.warn, [ 'a', 'b', 'c' ] );

	d.add( group( 'old', [
		text( SAFE.x, 214, 'before', { size: 40, weight: 900 } ),
		text( SAFE.x + 150, 214, '4 reads, 4 places', { id: 'old-cost', size: 30, weight: 700, fill: C.warn } ),
		group( 'old-rows', [
			text( SAFE.x, IY + 32, 'index buffer', { size: 28, fill: C.dim } ),
			text( SAFE.x, VY + 32, 'vertex buffer', { size: 28, fill: C.dim } ),
			indices.rest, vertices.rest,
		] ),
		group( 'old-indices', indices.marked ),
		group( 'old-jumps', [ 0, 1, 2 ].map( ( j ) => arrow( indices.at( 11 + j ), IY + 50, vertices.at( [ 2, 17, 9 ][ j ] ), VY - 6, { stroke: C.warn, sw: 3.5 } ) ).map( ( svg ) => group( null, svg, { cls: 'jump' } ) ) ),
		group( 'old-vertices', vertices.marked ),
	] ) );

	// the thread that reads it: the read of the vertices depends on the read of the indices, so it waits twice

	const DY = 700, dep = thread( X, DY, 64, 2, 60, ( W - 180 ) / 2, { id: 'dep', label: [ 'wait for the indices', 'wait for the vertices' ] } );

	d.add( group( 'dep-all', [
		text( SAFE.x, DY + 42, 'one thread', { size: 28, fill: C.dim } ),
		dep.svg,
		text( X, DY + 128, [[ 'Dependent reads', C.sun ], ': no vertex without its index' ], { id: 'dep-note', size: 30, weight: 700 } ),
	] ) );

	// and the two ways side by side, small: two waits, and one

	const SX = 1300, was = thread( SX, 812, 30, 2, 24, 120, { id: 'was' } ), now = thread( SX, 854, 30, 1, 24, 120, { id: 'now' } );

	d.add( group( 'waits', [
		text( SX - 20, 835, 'before', { size: 24, fill: C.dim, anchor: 'end' } ),
		was.svg,
		text( SX + was.w + 20, 835, 'waits twice', { size: 24, weight: 700, fill: C.warn } ),
		text( SX - 20, 877, 'inline', { size: 24, fill: C.dim, anchor: 'end' } ),
		now.svg,
		text( SX + now.w + 20, 877, 'waits once', { size: 24, weight: 700, fill: C.good } ),
	] ) );

	// ---- after: the record, to scale

	const RY = 548, RW = 1160;

	const record = strip( SAFE.x, RY, RW, [
		{ n: 3, label: 'edge1', sub: 'b − a', color: C.sun },
		{ n: 1, label: 'i0', sub: 'index', color: C.violet },
		{ n: 3, label: 'edge2', sub: 'c − a', color: C.sun },
		{ n: 1, label: 'i1', sub: 'index', color: C.violet },
		{ n: 3, label: 'a', sub: 'first vertex', color: C.bounce },
		{ n: 1, label: 'i2', sub: 'index', color: C.violet },
	], { id: 'rec', h: 88, size: 28 } );

	d.add( group( 'new-head', [
		text( SAFE.x, 500, 'inlineTriangles', { size: 40, weight: 900, mono: true } ),
		text( SAFE.x + 402, 500, '1 read', { id: 'new-cost', size: 30, weight: 700, fill: C.good } ),
	] ) );

	d.add( group( 'ruler', [
		[ 0, 16, 32, 48 ].map( ( bytes ) => [
			line( SAFE.x + RW * bytes / 48, RY - 14, SAFE.x + RW * bytes / 48, RY - 3, { stroke: C.faint, sw: 2 } ),
			text( SAFE.x + RW * bytes / 48, RY - 20, bytes, { size: 22, fill: C.dim, mono: true, anchor: bytes === 0 ? 'start' : bytes === 48 ? 'end' : 'middle' } ),
		] ),
		text( SAFE.x + RW - 60, RY - 20, 'bytes', { size: 22, fill: C.dim, anchor: 'end' } ),
		[ 0, 1, 2 ].map( ( i ) => rect( SAFE.x + i * RW / 3 + 3, RY, RW / 3 - 6, 88, { stroke: C.edge, sw: 2, rx: 8 } ) ),
	] ) );

	d.add( record.svg );

	// the triangle that the record holds

	const a = [ 1370, 664 ], b = [ 1790, 610 ], c = [ 1590, 468 ];

	d.add( group( 'tri', [
		polygon( [ a, b, c ], { fill: '#1c2128', stroke: C.faint, sw: 2.5, 'stroke-linejoin': 'round' } ),
		text( b[ 0 ] + 6, b[ 1 ] + 38, 'b', { size: 28, fill: C.dim, mono: true, anchor: 'end' } ),
		text( c[ 0 ] + 18, c[ 1 ] + 6, 'c', { size: 28, fill: C.dim, mono: true } ),
	] ) );

	d.add( group( 'tri-edges', [
		arrow( a[ 0 ], a[ 1 ], b[ 0 ] - 6, b[ 1 ] + 1, { stroke: C.sun, sw: 5, head: 18 } ),
		arrow( a[ 0 ], a[ 1 ], c[ 0 ] - 3, c[ 1 ] + 5, { stroke: C.sun, sw: 5, head: 18 } ),
		text( 1600, 676, 'edge1', { size: 28, weight: 700, fill: C.sun, mono: true, anchor: 'middle' } ),
		text( 1452, 548, 'edge2', { size: 28, weight: 700, fill: C.sun, mono: true, anchor: 'end' } ),
	] ) );

	d.add( group( 'tri-a', [
		circle( a[ 0 ], a[ 1 ], 11, { fill: C.bounce, stroke: C.ground, sw: 3 } ),
		text( a[ 0 ] - 20, a[ 1 ] + 10, 'a', { size: 30, weight: 700, fill: C.bounce, mono: true, anchor: 'end' } ),
	] ) );

	// the records of the leaves, one after another

	const OY = 742, leaves = [ 3, 2, 4, 1, 3, 2 ], total = leaves.reduce( ( sum, count ) => sum + count, 0 ), ow = W / total;
	let index = 0;

	d.add( group( 'order', [
		text( SAFE.x, OY + 32, 'in leaf order', { size: 28, fill: C.dim } ),
		leaves.map( ( count, leaf ) => Array.from( { length: count }, () => {

			const x = X + ( index ++ ) * ow, fill = C.kids[ leaf % 4 ];

			return group( null, [
				rect( x + 3, OY, ow - 6, 46, { fill, 'fill-opacity': 0.2, stroke: fill, sw: 2, rx: 5 } ),
				[ 1, 2 ].map( ( i ) => line( x + 3 + ( ow - 6 ) * i / 3, OY + 6, x + 3 + ( ow - 6 ) * i / 3, OY + 40, { stroke: fill, sw: 1.5, opacity: 0.6 } ) ),
			], { cls: 'tri-rec' } );

		} ) ),
	] ) );

	d.add( group( 'one-read', [
		rect( X - 4, OY - 8, ow * leaves[ 0 ] + 8, 62, { stroke: C.good, sw: 4, rx: 10 } ),
		text( X + ow * leaves[ 0 ] + 22, OY - 16, 'a leaf: one read', { size: 26, weight: 700, fill: C.good, anchor: 'end' } ),
	] ) );

	d.add( badge( SAFE.x, 818, '+36 bytes', 'per triangle, opt-in', { id: 'bytes', fill: C.sun, size: 38, h: 68 } ) );
	d.add( badge( SAFE.x + 640, 818, '+15%', 'ray queries', { id: 'rays', h: 68 } ) );

	// ---- the story: before fills the frame, then makes room

	tl.set( '#old', { y: 190 }, 0 );
	tl.show( '#old-rows', 0.3 );
	tl.show( '#old-cost', d.cue( 'somewhere else' ), { x: - 20 } );
	tl.show( '#old-indices .mark', d.cue( 'read three indices' ), { stagger: 0.12, scale: 0.5 } );
	tl.show( '#old-jumps .jump', d.cue( 'three separate vertex reads' ), { stagger: 0.3 } );
	tl.show( '#old-vertices .mark', d.cue( 'three separate vertex reads', 0.25 ), { stagger: 0.3, scale: 0.5 } );

	const chain = d.cue( 'Those are dependent', - 0.1 );

	tl.show( '#dep-all', chain, { y: 14 } );
	tl.show( '#dep-work0', chain + 0.1, { scale: 0.5 } );
	tl.show( '#dep-wait0', chain + 0.3 );
	tl.show( '#dep-note', d.cue( 'dependent reads again', 0.2 ), { x: - 16 } );
	tl.show( '#dep-work1', d.cue( 'the vertices can\'t', - 0.2 ), { scale: 0.5 } );
	tl.show( '#dep-wait1', d.cue( 'the vertices can\'t' ) );
	tl.show( '#dep-work2', d.cue( 'until the indices arrive', 0.6 ), { scale: 0.5 } );
	tl.hide( '#dep-all', d.cue( 'a new option', - 0.8 ) );

	tl.to( '#old', { y: 0, opacity: 0.45, duration: 0.7, ease: 'power2.inOut' }, d.cue( 'a new option', - 0.5 ) );
	tl.show( '#new-head', d.cue( 'inline triangles' ), { x: - 24 } );
	tl.set( '#new-cost', { opacity: 0 }, 0 );
	tl.show( '#ruler', d.cue( 'one 48-byte record', - 0.2 ) );
	tl.show( '#tri', d.cue( 'one 48-byte record' ) );
	tl.show( '#order', d.cue( 'in BVH order', - 0.2 ) );
	tl.show( '#order .tri-rec', d.cue( 'in BVH order', - 0.2 ), { stagger: 0.04, scale: 0.6 } );

	tl.show( '#rec-f4, #tri-a', d.cue( 'the first vertex' ), { y: 14 } );
	tl.show( '#rec-f0, #rec-f2', d.cue( 'the two edges' ), { y: 14, stagger: 0.2 } );
	tl.show( '#tri-edges', d.cue( 'the two edges' ) );
	tl.show( '#rec-f1, #rec-f3, #rec-f5', d.cue( 'the three indices' ), { y: 14, stagger: 0.15 } );

	tl.show( '#one-read', d.cue( 'One contiguous read' ) );
	tl.to( '#new-cost', { opacity: 1, duration: 0.3 }, d.cue( 'One contiguous read' ) );
	tl.show( '#waits', d.cue( 'One contiguous read', 0.4 ), { y: 12 } );
	tl.pulse( '#rec-f0, #rec-f2', d.cue( 'already there', - 0.4 ), { amount: 1.05 } );

	tl.show( '#bytes', d.cue( '36 more bytes' ), { y: 14 } );
	tl.show( '#rays', d.cue( '15 percent', - 0.2 ), { y: 14 } );

}
