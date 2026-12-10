// Smaller leaves: one scene built for leaves of ten, of four, and with the heuristic alone ending a leaf,
// with the real leaf boxes and what a few hundred random rays cost in each tree.

import { view } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, rect, text as plain } from '../shared/draw.js';
import { badge, leafStudy, text } from './_leaves.js';

export default function ( d ) {

	const { tl } = d;
	const { scene, trees } = leafStudy();
	const v = view( SAFE.x, 212, 1100, 620 );

	// the triangles, and the leaves of each tree over them

	d.add( group( 'scene', scene.map( ( item ) => v.triangle( item ) ) ) );

	trees.forEach( ( tree ) => d.add( group( `boxes${ tree.target }`, tree.leaves.map( ( leaf ) => v.box( leaf, { cls: 'leaf', stroke: C.sun, sw: 2.5, fill: C.sun, 'fill-opacity': 0.08 } ) ) ) ) );

	// the setting

	const RX = 1250, T0 = RX + 24, T1 = SAFE.right - 24, TY = 262;
	const stops = [ T0, ( T0 + T1 ) / 2, T1 ];

	d.add( group( 'slider', [
		text( RX, 206, 'triangles per leaf, at most', { size: 28, fill: C.dim } ),
		line( T0, TY, T1, TY, { stroke: C.edge, sw: 10 } ),
		trees.map( ( tree, i ) => [
			circle( stops[ i ], TY, 7, { fill: C.faint } ),
			text( stops[ i ], TY + 58, tree.target, { cls: `stop stop${ i }`, size: 36, weight: 900, mono: true, anchor: 'middle', fill: C.dim } ),
		] ),
		circle( stops[ 0 ], TY, 18, { id: 'knob', fill: C.sun, stroke: C.ground, sw: 4 } ),
	] ) );

	d.add( text( SAFE.right, TY + 100, 'the heuristic decides', { id: 'sah', size: 28, weight: 700, fill: C.sun, anchor: 'end' } ) );

	// what a ray costs, averaged over the same random rays

	const stat = ( id, x, value, lines ) => group( id, [
		plain( x, 458, value, { id: `${ id }-v`, size: 64, weight: 900, mono: true } ),
		lines.map( ( content, i ) => text( x, 496 + i * 30, content, { size: 24, fill: C.dim } ) ),
	] );

	const first = trees[ 0 ];

	d.add( group( 'stats', [
		stat( 'tris', RX, Math.round( first.triangles ), [ 'triangles tested', 'per ray' ] ),
		stat( 'nodes', RX + 222, Math.round( first.nodes ), [ 'nodes visited', 'per ray' ] ),
		stat( 'count', RX + 420, first.leaves.length, [ 'leaves' ] ),
	] ) );

	// why a small leaf was dear, and is not any more

	const IY = 580, SW = 56;

	d.add( group( 'own', [
		rect( RX, IY, SW * 4, 44, { fill: C.warn, 'fill-opacity': 0.14, stroke: C.warn, sw: 2.5, rx: 6 } ),
		text( RX + SW * 2, IY + 30, 'leaf', { size: 24, weight: 700, anchor: 'middle' } ),
		text( RX + SW * 4 + 20, IY + 31, 'a node of its own', { size: 26, fill: C.warn } ),
	] ) );

	d.add( group( 'slot', [
		rect( RX, IY + 62, SW * 4, 44, { fill: C.panel, stroke: C.dim, sw: 2.5, rx: 6 } ),
		[ 0, 1, 2, 3 ].map( ( i ) => rect( RX + i * SW + 5, IY + 67, SW - 10, 34, { fill: i === 2 ? C.good : C.faint, 'fill-opacity': i === 2 ? 0.9 : 0.35, rx: 4 } ) ),
		text( RX + SW * 4 + 20, IY + 93, 'a slot of its parent', { size: 26, fill: C.good } ),
	] ) );

	d.add( badge( RX, 716, '+30%', 'at 4', { id: 'b30' } ) );
	d.add( badge( RX + 264, 716, '+10%', 'at 1', { id: 'b10' } ) );

	// the price

	const BX = RX + 190, BW = SAFE.right - BX, start = 17.9, now = 15.5; // megabytes of the node buffer, from docs/facts.md

	d.add( group( 'price', [
		text( RX, 838, 'node buffer', { size: 26, fill: C.dim } ),
		rect( BX, 818, BW, 12, { fill: C.dim, rx: 3 } ),
		rect( BX, 840, BW * now / start, 12, { fill: C.sun, rx: 3 } ),
		text( BX, 882, [[ 'at the start', C.dim ], '   ', [ 'now', C.sun ]], { size: 24 } ),
	] ) );

	d.add( text( SAFE.x, 874, `${ trees[ 0 ].wideNodes } nodes  →  ${ trees[ 2 ].wideNodes } nodes, and a longer build`, { id: 'more', size: 28, fill: C.dim } ) );

	// the story

	const setting = ( i, at ) => {

		const tree = trees[ i ], last = trees[ i - 1 ];

		tl.to( '#knob', { x: stops[ i ] - stops[ 0 ], duration: 0.6, ease: 'power2.inOut' }, at );
		tl.hide( `#boxes${ last.target }`, at, { duration: 0.3 } );
		tl.show( `#boxes${ tree.target } .leaf`, at + 0.3, { stagger: 0.6 / tree.leaves.length, scale: 0.6 } );
		// a count that does not show its first value before its time
		const count = ( selector, from, to ) => tl.fromTo( selector, { textContent: from }, { textContent: to, duration: 0.8, ease: 'power1.out', snap: { textContent: 1 }, immediateRender: false }, at + 0.3 );

		count( '#tris-v', Math.round( last.triangles ), Math.round( tree.triangles ) );
		count( '#count-v', last.leaves.length, tree.leaves.length );
		tl.set( '#nodes-v', { textContent: Math.round( tree.nodes ) }, at + 0.7 );

	};

	tl.show( '#scene', 0.2 );
	tl.show( '#slider', d.cue( 'The old trees', - 0.2 ), { x: 24 } );
	tl.show( '#boxes10 .leaf', d.cue( 'ten triangles per leaf', - 0.2 ), { stagger: 0.04, scale: 0.6 } );
	tl.show( '#stats', d.cue( 'ten triangles per leaf', 0.4 ), { y: 14 } );

	tl.show( '#own', d.cue( 'every leaf cost' ), { x: 24 } );
	tl.show( '#slot', d.cue( 'leaves now live' ), { x: 24 } );
	tl.to( '#own', { opacity: 0.35, duration: 0.3 }, d.cue( 'leaves now live' ) );

	setting( 1, d.cue( 'I went to four' ) );
	tl.show( '#b30', d.cue( '30 percent', - 0.1 ), { y: 14 } );

	setting( 2, d.cue( 'dropped the target to one' ) );
	tl.show( '#sah', d.cue( 'the surface area heuristic' ), { y: 10 } );
	tl.show( '#b10', d.cue( 'another 10 percent', 0.2 ), { y: 14 } );

	tl.show( '#more', d.cue( 'more nodes' ), { y: 10 } );
	tl.show( '#price', d.cue( 'the node buffer' ), { y: 10 } );

}
