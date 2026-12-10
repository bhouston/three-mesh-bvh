// How a GPU runs the loop: a ray is a thread, threads run as a warp, and a warp runs one instruction for all
// of them. At a branch it runs both sides, and each half of it waits for the other. Then a loop that is
// the same for every thread, beside one full of special cases.

import { random } from '../shared/bvh2d.js';
import { C, SAFE, circle, group, line, panel, rect, text } from '../shared/draw.js';
import { key, lanes } from './_gpu.js';

// which threads of the warp take the branch: half of them
const TAKEN = '10110100110100100110100110010110';
const COUNT = TAKEN.length, taken = ( lane ) => TAKEN[ lane ] === '1';

// the instructions of the loop, and the side of the branch an instruction is on
const STEPS = [[ 'load node' ], [ 'test its boxes' ], [ 'hit?' ], [ '  yes: push child', C.sun ], [ '  no: pop stack', C.bounce ]];

export default function ( d ) {

	const { tl } = d;

	d.add( text( SAFE.x, 230, 'Threads run in lockstep', { id: 'head', size: 52, weight: 900 } ) );

	// ---- one warp: its rays, its threads, and below each thread what it does at each instruction

	const GX = 600, GW = SAFE.right - GX, CW = GW / COUNT, GY = 430, PITCH = 64, BOTTOM = GY + STEPS.length * PITCH;
	const mid = ( lane ) => GX + ( lane + 0.5 ) * CW;
	const head = ( lane, opts ) => rect( mid( lane ) - 13, 362, 26, 26, { rx: 5, ...opts } );

	d.add( group( 'one', [
		text( GX - 30, 326, 'rays', { id: 'ray-label', size: 30, weight: 700, anchor: 'end', fill: C.bounce } ),
		text( GX - 30, 386, 'threads', { id: 'thread-label', size: 30, weight: 700, anchor: 'end' } ),
		group( 'rays', Array.from( { length: COUNT }, ( _, lane ) => group( undefined, [
			line( mid( lane ) - 9, 296, mid( lane ) + 7, 336, { stroke: C.bounce, sw: 3.5 } ),
			circle( mid( lane ) - 9, 296, 5, { fill: C.bounce } ),
		], { cls: 'ray' } ) ) ),
		group( 'tracks', Array.from( { length: COUNT }, ( _, lane ) => rect( GX + lane * CW + 3, GY, CW - 6, BOTTOM - GY, { fill: C.panel, rx: 4 } ) ) ),
		group( 'threads', Array.from( { length: COUNT }, ( _, lane ) => head( lane, { cls: 'thread', fill: C.panel, stroke: C.ink, sw: 2.5 } ) ) ),
		group( 'sides', Array.from( { length: COUNT }, ( _, lane ) => head( lane, { cls: taken( lane ) ? 'yes' : 'no', fill: taken( lane ) ? C.sun : C.bounce } ) ) ),
		group( 'warp', [
			rect( GX - 12, 348, GW + 24, BOTTOM - 348 + 12, { stroke: C.sun, sw: 3.5, rx: 12 } ),
			text( SAFE.right, BOTTOM + 58, 'one warp', { size: 32, weight: 900, anchor: 'end', fill: C.sun } ),
		] ),

		// the instructions, and the one the warp is at
		group( 'list', [
			panel( SAFE.x, GY - 12, GX - 40 - SAFE.x, BOTTOM - GY + 24 ),
			rect( SAFE.x + 10, GY + 4, GX - 60 - SAFE.x, PITCH - 8, { id: 'pc', fill: C.sun, 'fill-opacity': 0.2, stroke: C.sun, sw: 2.5, rx: 8 } ),
			STEPS.map( ( [ words, fill ], i ) => text( SAFE.x + 32, GY + i * PITCH + PITCH / 2 + 10, words, { size: 28, weight: 700, mono: true, fill } ) ),
		] ),

		lanes( GX, GY, GW, BOTTOM - GY, COUNT, STEPS.length, { id: 'grid', idle: ( lane, step ) => step === 3 ? ! taken( lane ) : step === 4 ? taken( lane ) : false } ),

		text( GX, BOTTOM + 58, 'one instruction, all threads', { id: 'together', size: 32, weight: 700, fill: C.good } ),
		group( 'legend', [ key( GX, BOTTOM + 56, C.good, 'working' ), key( GX + 190, BOTTOM + 56, C.warn, 'waiting', { idle: true } ) ] ),
		text( GX + 420, BOTTOM + 56, 'two steps for one step of work', { id: 'waste', size: 30, weight: 700, fill: C.warn } ),
	] ) );

	// ---- two loops, side by side: the same work in every thread, and special cases

	const LANES = 16, LOOPS = 8, PW = 800, TOP = 340, PH = 400, rnd = random( 11 );
	const holes = Array.from( { length: LANES * LOOPS }, () => rnd() < 0.45 );

	const loop = ( id, x, words, verdict, fill, idle ) => {

		const busy = 1 - Array.from( { length: LANES * LOOPS }, ( _, i ) => idle( i % LANES, Math.floor( i / LANES ) ) ).filter( Boolean ).length / ( LANES * LOOPS );

		return group( id, [
			text( x, 306, words, { size: 44, weight: 900 } ),
			text( x + PW, 306, verdict, { id: `${ id }-verdict`, size: 52, weight: 900, anchor: 'end', fill } ),
			lanes( x, TOP, PW, PH, LANES, LOOPS, { id: `${ id }-grid`, idle } ),
			text( x, TOP + PH + 62, 'busy', { size: 30, weight: 700, fill: C.dim } ),
			rect( x + 100, TOP + PH + 34, PW - 100, 36, { fill: C.warn, 'fill-opacity': 0.14, stroke: C.edge, sw: 2, rx: 8 } ),
			rect( x + 100, TOP + PH + 34, ( PW - 100 ) * busy, 36, { id: `${ id }-bar`, fill: C.good, rx: 8 } ),
		] );

	};

	d.add( loop( 'same', SAFE.x, 'Same work every step', 'fast', C.good, () => false ) );
	d.add( loop( 'cases', SAFE.right - PW, 'Special cases', 'slow', C.warn, ( lane, step ) => holes[ step * LANES + lane ] ) );

	// ---- when

	tl.show( '#head', 0.2, { x: - 24 } );
	tl.show( '#list', d.cue( 'how a GPU', - 0.2 ), { x: - 24 } );
	tl.set( '#pc', { opacity: 0 }, 0 );

	tl.show( '#ray-label', d.cue( 'Every ray' ) );
	tl.show( '#rays .ray', d.cue( 'Every ray' ), { stagger: 0.02, y: - 16 } );
	tl.show( '#thread-label', d.cue( 'its own thread' ) );
	tl.show( '#threads .thread', d.cue( 'its own thread' ), { stagger: 0.02, scale: 0.4 } );

	tl.show( '#tracks', d.cue( 'They run in groups' ) );
	tl.show( '#warp', d.cue( 'They run in groups', 0.2 ) );

	// one instruction at a time, for every thread of the warp

	const at = [ d.cue( 'a warp executes' ), d.cue( 'one instruction at a time', 0.2 ), d.cue( 'for all of its threads', 0.3 ), d.cue( 'the warp runs' ), d.cue( 'both sides', 0.2 ) ];

	at.forEach( ( time, i ) => {

		tl.to( '#pc', { opacity: 1, y: i * PITCH, duration: 0.25, ease: 'power2.out' }, time );
		tl.show( `#grid-s${ i }`, time + 0.1, { duration: 0.25 } );

	} );

	tl.show( '#together', d.cue( 'for all of its threads', - 0.2 ), { y: 12 } );

	// a branch: half of the threads go one way

	tl.show( '#sides .yes', d.cue( 'If half the threads' ), { duration: 0.3, scale: 0.4 } );
	tl.show( '#sides .no', d.cue( 'and half don\'t' ), { duration: 0.3, scale: 0.4 } );
	tl.hide( '#together', at[ 3 ] - 0.3 );
	tl.show( '#legend', at[ 3 ] );
	tl.show( '#waste', d.cue( 'each half waits' ), { x: - 16 } );
	tl.pulse( '#grid .idle', d.cue( 'waits while' ), { amount: 1.25 } );

	// the two loops

	const fast = d.cue( 'So a loop', - 0.2 ), slow = d.cue( 'and a loop full', - 0.2 );
	const fill = ( id, time ) => tl.fromTo( `#${ id }-bar`, { scaleX: 0, transformOrigin: '0% 50%' }, { scaleX: 1, duration: 0.6, ease: 'power2.out' }, time );

	tl.hide( '#one', fast - 0.2 );
	tl.show( '#same', fast + 0.1 );
	tl.show( '#same-grid .step', fast + 0.2, { stagger: 0.08, duration: 0.2 } );
	fill( 'same', d.cue( 'the same thing' ) );
	tl.show( '#same-verdict', d.cue( 'is fast' ), { scale: 0.6 } );

	tl.show( '#cases', slow + 0.1 );
	tl.show( '#cases-grid .step', slow + 0.2, { stagger: 0.08, duration: 0.2 } );
	fill( 'cases', d.cue( 'special cases' ) );
	tl.show( '#cases-verdict', d.cue( 'is slow' ), { scale: 0.6 } );

}
