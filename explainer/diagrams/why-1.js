// Four ways to better lighting, each in the same room in cross-section, and each of them made of rays.

import { C, SAFE, group, rect, text } from '../shared/draw.js';
import { TECHNIQUES, technique } from './_intro.js';

export default function ( d ) {

	const { tl } = d;
	const gap = 24, pw = ( SAFE.w - gap ) / 2, ph = ( SAFE.h - gap ) / 2;

	TECHNIQUES.forEach( ( { key, title, sub }, i ) => {

		const x = SAFE.x + ( i % 2 ) * ( pw + gap ), y = SAFE.y + Math.floor( i / 2 ) * ( ph + gap );
		const drawn = technique( key, { x: x + 24, y: y + 78, w: pw - 48, h: ph - 100 } );

		d.add( group( `p${ i }`, [
			rect( x, y, pw, ph, { fill: C.panel, stroke: C.edge, sw: 2, rx: 14 } ),
			group( `p${ i }-room`, drawn.room ),
			group( `p${ i }-light`, drawn.light ),
			drawn.things,
			group( `p${ i }-title`, [
				text( x + 28, y + 52, title, { size: 36, weight: 700 } ),
				text( x + pw - 28, y + 50, [[ sub, C.dim ]], { size: 24, mono: true, anchor: 'end' } ),
			] ),
			group( `p${ i }-rays`, drawn.rays ),
			group( `p${ i }-shadows`, drawn.shadows ),
			group( `p${ i }-ends`, drawn.ends ),
			group( `p${ i }-marks`, drawn.marks ),
		] ) );

		tl.show( `#p${ i }`, 0.2 + i * 0.25, { y: 16 } );
		tl.show( `#p${ i }-light`, d.cue( 'lighting quality' ) + i * 0.2, { duration: 0.6 } );

	} );

	// each technique is drawn into its room as it is named: what casts the rays, then the rays

	const rays = ( i, at, stagger, duration = 0.45 ) => {

		tl.show( `#p${ i }-title`, at - 0.2, { x: - 16 } );
		tl.show( `#p${ i }-marks .mark`, at, { duration: 0.3, stagger: 0.03 } );
		tl.draw( `#p${ i }-rays .ray`, at + 0.4, { duration, stagger, ease: 'power1.in' } );
		tl.show( `#p${ i }-ends .dot`, at + 0.4 + duration, { duration: 0.15, stagger } );

	};

	rays( 0, d.cue( 'Baking a lightmap' ), 0.07 );
	rays( 1, d.cue( 'Lumen-style' ), 0.05 );
	rays( 2, d.cue( 'GIBS-style' ), 0.05 );

	// the ray of one pixel, then the bounces that extend its path, then the shadow ray of each

	const paths = d.cue( 'Real-time path tracing' );

	tl.show( '#p3-title', paths - 0.2, { x: - 16 } );
	tl.show( '#p3-marks .mark', paths, { duration: 0.3 } );
	tl.draw( '#p3-rays .first', paths + 0.4, { duration: 0.5, ease: 'none' } );
	tl.show( '#p3-ends .first', paths + 0.9, { duration: 0.15 } );

	// its neighbours, whose samples it reuses
	tl.draw( '#p3-rays .near', d.cue( 'across pixels', - 0.2 ), { duration: 0.4, stagger: 0.1, ease: 'none' } );
	tl.show( '#p3-ends .near', d.cue( 'across pixels', 0.2 ), { duration: 0.15, stagger: 0.1 } );

	tl.draw( '#p3-rays .bounce', d.cue( 'a path to extend', - 0.2 ), { duration: 0.35, stagger: 0.35, ease: 'none' } );
	tl.show( '#p3-ends .bounce', d.cue( 'a path to extend', 0.15 ), { duration: 0.15, stagger: 0.35 } );
	tl.show( '#p3-shadows .shadow', d.cue( 'a shadow ray', - 0.1 ), { duration: 0.35, stagger: 0.3 } );

}
