import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

// The sources are here, in explainer/. Everything a tool writes goes below the output root.
export const root = path.dirname( path.dirname( fileURLToPath( import.meta.url ) ) );
export const out = process.env.BVH_EXPLAINER_OUT ?? path.join( os.homedir(), 'Coding/OpenSource/three-mesh-bvh-explainer' );

// A draft is a quarter of the pixels and a third of the frames.
export const modes = {
	draft: { width: 960, height: 540, fps: 10, quality: 'draft' },
	final: { width: 1920, height: 1080, fps: 30, quality: 'high' },
};

// Characters of narration per second, used for a segment that has no voiceover yet.
const SCRATCH_RATE = 17;

export function parseArgs( argv = process.argv.slice( 2 ) ) {

	const flags = {}, args = [];

	for ( let i = 0; i < argv.length; i ++ ) {

		if ( ! argv[ i ].startsWith( '--' ) ) args.push( argv[ i ] );
		else if ( i + 1 < argv.length && ! argv[ i + 1 ].startsWith( '--' ) ) flags[ argv[ i ].slice( 2 ) ] = argv[ ++ i ];
		else flags[ argv[ i ].slice( 2 ) ] = true;

	}

	return { flags, args };

}

export function loadScript() {

	return JSON.parse( fs.readFileSync( path.join( root, 'script.json' ), 'utf8' ) );

}

// The start of each word of a text as [ index of its first character, seconds ].
export function wordStarts( text ) {

	return [ ...text.matchAll( /\S+/g ) ].map( ( match ) => match.index );

}

/**
 * The timing of a segment: the length of its voiceover and when each word of its text starts.
 * Measured from the voiceover when there is one, and estimated from the length of the text otherwise.
 *
 * @param {Object} segment - A segment of the script.
 * @returns {{spoken: number, words: Array<Array<number>>, measured: boolean}}
 */
export function timing( segment ) {

	const text = segment.text ?? '';
	const file = path.join( out, 'audio', segment.id + '.words.json' );

	if ( text !== '' && fs.existsSync( file ) ) {

		const data = JSON.parse( fs.readFileSync( file, 'utf8' ) );
		if ( data.text === text ) return { spoken: data.duration, words: data.words, measured: true };

	}

	return { spoken: text.length / SCRATCH_RATE, words: wordStarts( text ).map( ( index ) => [ index, index / SCRATCH_RATE ] ), measured: false };

}
