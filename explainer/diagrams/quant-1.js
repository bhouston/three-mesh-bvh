// Four float boxes do not fit in a node. The trade: a little arithmetic for less memory. So the boxes go onto a grid: an origin, a step per axis,
// and 8 bits a side, rounded outward. The grid is drawn 16 times coarser than the real one, to be seen.

import { build, collapse, hitBox, hitTriangle, makeScene, pointAt, ray } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, polygon, rect, strip } from '../shared/draw.js';
import { key, thread } from './_gpu.js';
import { text } from './_node.js';

export default function ( d ) {

	const { tl } = d;

	// 1. four boxes of floats against the 64 bytes of a node, to scale

	const BYTE = SAFE.w / 96, BAR = 420;

	d.add( text( SAFE.x, 230, 'Four float boxes', { id: 'head-a', size: 52, weight: 900 } ) );

	const floats = strip( SAFE.x, BAR, SAFE.w, C.kids.map( ( color, i ) => ( { n: 6, label: `child ${ i }`, sub: '6 floats', color } ) ), { id: 'floats', h: 150, size: 30 } );

	d.add( floats.svg );

	d.add( group( 'budget', [
		line( SAFE.x, BAR - 44, SAFE.x + 64 * BYTE, BAR - 44, { stroke: C.good, sw: 4 } ),
		line( SAFE.x, BAR - 58, SAFE.x, BAR - 30, { stroke: C.good, sw: 4 } ),
		line( SAFE.x + 64 * BYTE, BAR - 58, SAFE.x + 64 * BYTE, BAR + 162, { stroke: C.good, sw: 4, dash: '10 8' } ),
		text( SAFE.x + 32 * BYTE, BAR - 64, 'one node · 64 bytes', { size: 30, weight: 700, fill: C.good, anchor: 'middle' } ),
	] ) );

	d.add( group( 'over', [
		rect( SAFE.x + 64 * BYTE + 2, BAR - 12, 32 * BYTE - 2, 174, { fill: C.warn, 'fill-opacity': 0.2 } ),
		line( SAFE.x + 64 * BYTE + 6, BAR - 44, SAFE.right, BAR - 44, { stroke: C.warn, sw: 4 } ),
		line( SAFE.right, BAR - 58, SAFE.right, BAR - 30, { stroke: C.warn, sw: 4 } ),
		text( SAFE.x + 80 * BYTE, BAR - 64, '32 too many', { size: 30, weight: 700, fill: C.warn, anchor: 'middle' } ),
	] ) );

	d.add( group( 'total', [
		text( SAFE.cx, 760, '96 bytes', { size: 110, weight: 900, fill: C.warn, anchor: 'middle', mono: true } ),
	] ) );

	// the trade: a thread that waits for big nodes, and one that works a little more and waits less.
	// Below them the same cache, which holds more of the smaller nodes: 96 bytes against 64, to scale.

	const TX = 420, TW = SAFE.right - TX - 280, WAIT = ( TW - 160 ) / 3;
	const slow = thread( TX, 330, 64, 3, 40, WAIT, { id: 'slow', label: 'wait' } );
	const quick = thread( TX, 440, 64, 3, 80, WAIT / 2, { id: 'quick', label: 'wait' } );
	const held = ( y, count, fill ) => Array.from( { length: count }, ( _, i ) => rect( TX + i * TW / count + 4, y, TW / count - 8, 64, { fill, 'fill-opacity': 0.2, stroke: fill, sw: 2.5, rx: 6 } ) );

	d.add( text( SAFE.x, 230, 'Trade arithmetic for memory', { id: 'head-t', size: 52, weight: 900 } ) );

	d.add( group( 'trade', [
		group( 'trade-slow', [
			text( TX, 300, 'one thread, over time', { size: 26, fill: C.dim } ),
			key( SAFE.right - 250, 300, C.good, 'work' ), key( SAFE.right - 120, 300, C.warn, 'wait', { idle: true } ),
			text( SAFE.x, 372, 'float boxes', { size: 30, weight: 700 } ),
			slow.svg,
		] ),
		group( 'trade-quick', [
			text( SAFE.x, 482, 'compressed', { size: 30, weight: 700, fill: C.good } ),
			quick.svg,
		] ),
		text( TX + quick.w + 28, 482, 'more work, less waiting', { id: 'trade-note', size: 30, weight: 700, fill: C.good } ),
		group( 'trade-cache', [
			text( TX, 590, 'the cache', { size: 26, fill: C.dim } ),
			text( SAFE.x, 652, 'float boxes', { size: 30, weight: 700 } ),
			text( SAFE.x, 742, 'compressed', { size: 30, weight: 700, fill: C.good } ),
			rect( TX - 6, 604, TW + 12, 166, { fill: C.panel, stroke: C.edge, sw: 2, rx: 10 } ),
			held( 610, 4, C.dim ),
			group( 'trade-more', held( 700, 6, C.good ) ),
			text( TX + TW + 28, 742, 'more tree fits', { id: 'trade-fits', size: 30, weight: 700, fill: C.good } ),
		] ),
		group( 'source', [
			rect( SAFE.x, 814, 452, 56, { fill: C.panel, stroke: C.edge, sw: 2, rx: 28 } ),
			text( SAFE.x + 226, 851, 'Ylitie, Karras, Laine · 2017', { size: 26, fill: C.dim, anchor: 'middle' } ),
		] ),
	] ) );

	// 2. a real wide node on its grid

	const scene = makeScene( { count: 16 } ), wide = collapse( build( scene ) ), kids = wide.children;
	const origin = [ 0, 1 ].map( ( axis ) => Math.min( ...kids.map( ( kid ) => kid.min[ axis ] ) ) );

	// the step of 8 bits is 1/16 and 1/32: one line in 16 is drawn, as if a side had 4 bits
	const step = [ 0, 1 ].map( ( axis ) => 2 ** Math.ceil( Math.log2( ( Math.max( ...kids.map( ( kid ) => kid.max[ axis ] ) ) - origin[ axis ] ) / 15 ) ) );
	const stored = kids.map( ( kid ) => ( {
		min: kid.min.map( ( v, axis ) => origin[ axis ] + Math.floor( ( v - origin[ axis ] ) / step[ axis ] ) * step[ axis ] ),
		max: kid.max.map( ( v, axis ) => origin[ axis ] + Math.ceil( ( v - origin[ axis ] ) / step[ axis ] ) * step[ axis ] ),
	} ) );

	const S = 1200 / ( 16 * step[ 0 ] ), GX = 620, GB = 815, GW = 16 * step[ 0 ] * S, GH = 16 * step[ 1 ] * S, GT = GB - GH;
	const px = ( x ) => GX + ( x - origin[ 0 ] ) * S, py = ( y ) => GB - ( y - origin[ 1 ] ) * S;
	const box = ( { min, max }, opts ) => rect( px( min[ 0 ] ), py( max[ 1 ] ), ( max[ 0 ] - min[ 0 ] ) * S, ( max[ 1 ] - min[ 1 ] ) * S, opts );
	const boxAttr = ( { min, max } ) => ( { x: px( min[ 0 ] ), y: py( max[ 1 ] ), width: ( max[ 0 ] - min[ 0 ] ) * S, height: ( max[ 1 ] - min[ 1 ] ) * S } );

	d.add( text( SAFE.x, 230, 'Boxes on a grid', { id: 'head-b', size: 52, weight: 900 } ) );

	d.add( group( 'grid', [
		Array.from( { length: 17 }, ( _, i ) => line( GX + i * step[ 0 ] * S, GT, GX + i * step[ 0 ] * S, GB, { cls: 'gl', stroke: '#39424d', sw: 2 } ) ),
		Array.from( { length: 17 }, ( _, i ) => line( GX, GB - i * step[ 1 ] * S, GX + GW, GB - i * step[ 1 ] * S, { cls: 'gl', stroke: '#39424d', sw: 2 } ) ),
	] ) );

	// one cell of it: the step on each axis
	d.add( group( 'cell', [
		rect( GX + 15 * step[ 0 ] * S, GT, step[ 0 ] * S, step[ 1 ] * S, { fill: C.sun, 'fill-opacity': 0.25, stroke: C.sun, sw: 3 } ),
		text( GX + 15.5 * step[ 0 ] * S, GT - 14, 'step x', { size: 24, fill: C.sun, anchor: 'middle', weight: 700 } ),
		text( GX + 15 * step[ 0 ] * S - 12, GT + step[ 1 ] * S / 2 + 8, 'step y', { size: 24, fill: C.sun, anchor: 'end', weight: 700 } ),
	] ) );

	d.add( group( 'tris', scene.map( ( item ) => polygon( item.points.map( ( [ x, y ] ) => [ px( x ), py( y ) ] ), { fill: '#3a424c', stroke: C.dim, sw: 1.5, 'stroke-linejoin': 'round', id: `tri${ item.index }` } ) ) ) );

	d.add( group( 'stored', stored.map( ( kid, i ) => box( kids[ i ], { id: `stored${ i }`, fill: C.kids[ i ], 'fill-opacity': 0.14, stroke: C.kids[ i ], sw: 4, rx: 2 } ) ) ) );
	d.add( group( 'real', kids.map( ( kid, i ) => box( kid, { cls: 'rb', stroke: C.kids[ i ], sw: 2.5, dash: '7 6' } ) ) ) );

	d.add( group( 'origin', [
		circle( GX, GB, 22, { id: 'origin-ring', fill: 'none', stroke: C.sun, sw: 3 } ),
		circle( GX, GB, 11, { fill: C.sun } ),
	] ) );

	// the steps along each axis, and the four sides of one child read off them

	const SHOWN = 3, side = stored[ SHOWN ], tint = C.kids[ SHOWN ];

	d.add( group( 'range', [
		text( GX, GB + 46, '0', { size: 28, mono: true, anchor: 'middle', fill: C.dim } ),
		text( GX + GW, GB + 46, '255', { size: 28, mono: true, anchor: 'end', fill: C.dim } ),
		text( GX - 20, GT + 10, '255', { size: 28, mono: true, anchor: 'end', fill: C.dim } ),
	] ) );

	d.add( group( 'sides', [
		[ side.min[ 0 ], side.max[ 0 ] ].map( ( x ) => [
			line( px( x ), py( side.min[ 1 ] ), px( x ), GB + 14, { stroke: tint, sw: 2.5, dash: '4 7' } ),
			circle( px( x ), GB, 7, { fill: tint } ),
		] ),
		[ side.min[ 1 ], side.max[ 1 ] ].map( ( y ) => [
			line( GX - 14, py( y ), px( side.min[ 0 ] ), py( y ), { stroke: tint, sw: 2.5, dash: '4 7' } ),
			circle( GX, py( y ), 7, { fill: tint } ),
		] ),
		text( px( side.min[ 0 ] ), GB + 46, 'min x', { size: 26, anchor: 'middle', fill: tint, weight: 700 } ),
		text( px( side.max[ 0 ] ), GB + 46, 'max x', { size: 26, anchor: 'middle', fill: tint, weight: 700 } ),
		text( GX - 20, py( side.min[ 1 ] ) + 9, 'min y', { size: 26, anchor: 'end', fill: tint, weight: 700 } ),
		text( GX - 20, py( side.max[ 1 ] ) + 9, 'max y', { size: 26, anchor: 'end', fill: tint, weight: 700 } ),
	] ) );

	// a ray through the margin between a real box and its stored one, on its way to a triangle of another child

	const aim = ray( [ 0.2, 5.75 ], [ Math.cos( - 6 * Math.PI / 180 ), Math.sin( - 6 * Math.PI / 180 ) ] );
	const enter = hitBox( aim, stored[ 1 ] ), hits = scene.map( ( item ) => [ hitTriangle( aim, item ), item ] ).filter( ( [ t ] ) => t >= 0 ).sort( ( a, b ) => a[ 0 ] - b[ 0 ] );

	if ( ! ( enter >= 0 && hitBox( aim, kids[ 1 ] ) < 0 && hits[ 0 ][ 0 ] > enter ) ) throw new Error( 'quant-1: the ray is not a false positive.' );

	const from = pointAt( aim, 0.75 ), at = pointAt( aim, enter ), to = pointAt( aim, hits[ 0 ][ 0 ] );

	d.add( group( 'ray', [
		line( px( from[ 0 ] ), py( from[ 1 ] ), px( to[ 0 ] ), py( to[ 1 ] ), { id: 'ray-line', stroke: C.ink, sw: 5, draw: true } ),
		circle( px( from[ 0 ] ), py( from[ 1 ] ), 9, { fill: C.ink } ),
	] ) );

	d.add( group( 'false', [
		circle( px( at[ 0 ] ), py( at[ 1 ] ), 16, { fill: C.ground, stroke: C.warn, sw: 5 } ),
	] ) );

	d.add( group( 'hit', [
		polygon( hits[ 0 ][ 1 ].points.map( ( [ x, y ] ) => [ px( x ), py( y ) ] ), { fill: C.good, 'fill-opacity': 0.5, stroke: C.good, sw: 3, 'stroke-linejoin': 'round' } ),
		circle( px( to[ 0 ] ), py( to[ 1 ] ), 12, { fill: C.good, stroke: C.ground, sw: 3 } ),
	] ) );

	// what each mark is, down the left

	const note = ( id, y, mark, title, sub, fill = C.ink ) => group( id, [
		mark,
		text( SAFE.x + 64, y + 10, title, { size: 34, weight: 700, fill } ),
		sub ? text( SAFE.x + 64, y + 48, sub, { size: 24, fill: C.dim } ) : '',
	] );

	d.add( note( 'n-origin', 340, circle( SAFE.x + 20, 340, 11, { fill: C.sun } ), 'origin', '3 floats' ) );
	d.add( note( 'n-step', 445, rect( SAFE.x + 2, 433, 36, 24, { fill: C.sun, 'fill-opacity': 0.25, stroke: C.sun, sw: 3 } ), 'step per axis', 'a power of two' ) );
	d.add( note( 'n-bits', 550, text( SAFE.x + 20, 563, '8', { size: 38, weight: 900, mono: true, fill: tint, anchor: 'middle' } ), 'bits per side', '0 … 255 steps' ) );
	d.add( note( 'n-out', 655, [
		rect( SAFE.x, 635, 40, 40, { stroke: C.ink, sw: 4, rx: 2 } ),
		rect( SAFE.x + 9, 644, 22, 22, { stroke: C.ink, sw: 2, dash: '4 4' } ),
	], 'rounded outward', 'stored holds real' ) );
	d.add( note( 'n-false', 760, circle( SAFE.x + 20, 760, 14, { fill: 'none', stroke: C.warn, sw: 5 } ), 'false positive', null, C.warn ) );
	d.add( note( 'n-miss', 825, circle( SAFE.x + 20, 825, 11, { fill: C.good } ), 'never a miss', null, C.good ) );

	// the timeline

	tl.show( '#head-a', 0.2, { x: - 24 } );
	tl.show( '#floats-f0, #floats-f1, #floats-f2, #floats-f3', d.cue( 'four-wide' ), { stagger: 0.3, x: - 20 } );
	tl.show( '#budget', d.cue( 'would need', - 0.2 ) );
	tl.show( '#over', d.cue( '96 bytes' ) );
	tl.show( '#total', d.cue( '96 bytes' ), { scale: 0.7 } );

	const trade = d.cue( 'This is the trade', - 0.3 ), swap = d.cue( 'Each node stores', - 0.4 );

	tl.hide( '#head-a, #floats, #budget, #over, #total', trade );
	tl.show( '#head-t', trade + 0.4, { x: - 24 } );
	tl.show( '#source', d.cue( 'Ylitie paper', - 0.2 ), { y: 12 } );
	tl.show( '#trade-slow', d.cue( 'a GPU has arithmetic' ), { x: - 20 } );
	tl.pulse( '#slow .wait', d.cue( 'memory is what it waits', 0.3 ), { amount: 1.06 } );
	tl.show( '#trade-quick', d.cue( 'So spend a little' ), { x: - 20 } );
	tl.show( '#trade-note', d.cue( 'to move less memory' ), { x: - 16 } );
	tl.show( '#trade-cache', d.cue( 'and more of the tree', - 0.2 ), { y: 16 } );
	tl.show( '#trade-more rect', d.cue( 'and more of the tree', 0.2 ), { stagger: 0.08, scale: 0.6 } );
	tl.show( '#trade-fits', d.cue( 'stays in the cache' ), { x: - 16 } );

	tl.hide( '#head-t, #trade', swap );
	tl.show( '#head-b', swap + 0.3, { x: - 24 } );
	tl.show( '#tris', swap + 0.3 );
	tl.show( '#real .rb', swap + 0.4, { stagger: 0.08 } );

	tl.show( '#origin', d.cue( 'one origin' ), { scale: 0.3 } );
	tl.show( '#n-origin', d.cue( 'one origin' ), { x: - 20 } );
	tl.pulse( '#origin-ring', d.cue( 'one origin', 0.5 ), { amount: 1.6 } );

	tl.show( '#grid .gl', d.cue( 'per axis' ), { stagger: 0.02 } );
	tl.show( '#cell', d.cue( 'power-of-two' ), { scale: 0.5 } );
	tl.show( '#n-step', d.cue( 'power-of-two' ), { x: - 20 } );

	// the sides of each box move out to the lines of the grid

	const snap = d.cue( 'eight bits per side' );

	stored.forEach( ( kid, i ) => tl.fromTo( `#stored${ i }`, { opacity: 0, attr: boxAttr( kids[ i ] ) }, { opacity: 1, attr: boxAttr( kid ), duration: 0.9, ease: 'power2.inOut' }, snap + i * 0.12 ) );
	tl.show( '#n-bits', snap, { x: - 20 } );
	tl.show( '#range', d.cue( '0 to 255' ) );
	tl.show( '#sides', d.cue( '0 to 255', 0.3 ) );

	tl.show( '#n-out', d.cue( 'always round outward' ), { x: - 20 } );
	tl.hide( '#sides', d.cue( 'always round outward' ) );
	tl.pulse( '#stored', d.cue( 'always round outward', 0.2 ), { amount: 1.02, duration: 0.7 } );
	tl.to( '#stored rect', { attr: { 'fill-opacity': 0.28 }, duration: 0.4 }, d.cue( 'stored box always' ) );
	tl.to( '#stored rect', { attr: { 'fill-opacity': 0.14 }, duration: 0.6 }, d.cue( 'stored box always', 1.2 ) );

	const shot = d.cue( 'You can get' );

	tl.show( '#ray', shot );
	tl.draw( '#ray-line', shot, { duration: 2.2, ease: 'none' } );
	tl.show( '#false', d.cue( 'false positive' ), { scale: 0.3 } );
	tl.show( '#n-false', d.cue( 'false positive' ), { x: - 20 } );
	tl.show( '#hit', d.cue( 'never a missed hit' ), { scale: 0.3 } );
	tl.show( '#n-miss', d.cue( 'never a missed hit' ), { x: - 20 } );

}
