// Generates the HyperFrames project of the video from the script, the diagrams and the timed voiceover:
// node tools/edit.js [--draft] [--only <segment>] [--layer picture|captions|brand]. Nothing is timed by hand.

import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import * as components from '../shared/components.js';
import { Timeline } from '../shared/timeline.js';
import { loadScript, modes, out, parseArgs, root, timing } from './lib.js';

const AGENDA = 2.5; // seconds an agenda card is shown

// Breaks a voiceover into caption lines, each from the start of its first word to the start of the next line.
function captionLines( text, words, spoken ) {

	const lines = [];
	let line = null;

	for ( const [ index, time ] of words ) {

		const word = text.slice( index ).match( /\S+/ )[ 0 ];

		if ( line !== null && ( line.text.length + word.length > 46 || /[.!?:]$/.test( line.text ) ) ) {

			lines.push( line );
			line = null;

		}

		if ( line === null ) line = { text: word, start: time };
		else line.text += ' ' + word;

	}

	if ( line !== null ) lines.push( line );

	return lines.map( ( line, i ) => ( { ...line, duration: ( lines[ i + 1 ]?.start ?? spoken ) - line.start } ) );

}

// What a diagram draws into and times against. See docs/diagrams.md.
class Diagram {

	constructor( id, tl, text, words, duration ) {

		this.id = id;
		this.tl = tl;
		this.text = text;
		this.words = words;
		this.duration = duration;
		this.parts = [];

	}

	// Adds SVG to the frame. Later parts are drawn over earlier ones.
	add( ...svg ) {

		this.parts.push( svg.flat( Infinity ).join( '' ) );

	}

	// The second of the segment at which `phrase` of its voiceover starts, plus `shift`.
	cue( phrase, shift = 0 ) {

		const index = this.text.indexOf( phrase );

		if ( index === - 1 ) throw new Error( `${ this.id }: "${ phrase }" is not in the voiceover.` );

		return Math.max( 0, this.words.findLast( ( word ) => word[ 0 ] <= index )[ 1 ] + shift );

	}

	html() {

		// the ids of a diagram are its own: they are prefixed here, as its selectors are by its timeline
		const body = this.parts.join( '\n' )
			.replace( /\bid="([^"]+)"/g, `id="${ this.id }-$1"` )
			.replace( /url\(#([^)]+)\)/g, `url(#${ this.id }-$1)` )
			.replace( /href="#([^"]+)"/g, `href="#${ this.id }-$1"` );

		return `<svg class="dg" viewBox="0 0 1920 1080"><rect class="dg-card" width="1920" height="1080" />\n${ body }\n</svg>`;

	}

}

/**
 * Writes a HyperFrames project to <out>/edit/<mode>/, or <out>/preview/<only>/ for a single segment.
 *
 * @param {Object} [options]
 * @param {boolean} [options.draft=false] - 960 by 540 at 10 frames per second.
 * @param {string} [options.only] - The id of the one segment to make a project of.
 * @param {string} [options.layer] - One layer of the video: `picture` (diagrams, cards and voiceover), or `captions` or `brand`, each on a transparent ground. All of them in one by default.
 * @returns {Promise<{project: string, duration: number, starts: Object<string,number>, captions: Array<Object>}>}
 */
export async function edit( { draft = false, only, layer } = {} ) {

	const mode = draft ? 'draft' : 'final', { width, height, fps } = modes[ mode ];
	const target = only ? path.join( out, 'preview', only ) : path.join( out, 'edit', mode, layer ?? 'all' );
	const script = loadScript();

	if ( only && ! script.segments.some( ( segment ) => segment.id === only ) ) throw new Error( `No segment "${ only }".` );

	// the agenda is the segments that start a section, and each of them is preceded by a card of it

	const sections = script.segments.filter( ( segment ) => segment.section !== undefined ).map( ( segment ) => segment.section );
	const html = [], captions = [], tl = new Timeline( width / 1920 ), starts = {};
	let time = 0, current = - 1, sectionStart = 0, costStart = null, terms = [];

	const closeSection = () => {

		if ( current >= 0 && time > sectionStart ) html.push( components.section( { id: `section${ current }`, number: current + 1, text: sections[ current ], start: sectionStart, duration: time - sectionStart }, tl ) );
		if ( costStart !== null && time > costStart ) html.push( components.cost( { id: `cost${ html.length }`, terms, start: costStart, duration: time - costStart }, tl ) );

	};

	for ( const segment of script.segments ) {

		const { id, text = '' } = segment, shown = only === undefined || only === id;

		if ( only !== undefined && starts[ only ] !== undefined ) break;

		if ( segment.section !== undefined ) {

			if ( shown ) closeSection();
			current ++;

			if ( only === undefined ) {

				html.push( components.agenda( { id: `${ id }-agenda`, sections, current, start: time, duration: AGENDA }, tl ) );
				time += AGENDA;

			}

			sectionStart = time;
			costStart = null;

		}

		if ( ! shown ) {

			// a single segment keeps the section and the cost that the segments before it set
			if ( segment.cost !== undefined ) [ terms, costStart ] = [ segment.cost, 0 ];
			continue;

		}

		const { spoken, words } = timing( segment );
		const length = Math.max( segment.duration ?? 0, spoken + ( segment.pad ?? 0.5 ) );

		// the cost of a ray is shown from the segment that names its terms on, or from `costCue`, a phrase of it,
		// and changes with them

		if ( segment.cost !== undefined ) {

			if ( costStart !== null && time > costStart ) html.push( components.cost( { id: `cost${ html.length }`, terms, start: costStart, duration: time - costStart }, tl ) );

			terms = segment.cost;
			costStart = time + ( segment.costCue ? words.findLast( ( word ) => word[ 0 ] <= text.indexOf( segment.costCue ) )[ 1 ] : 0 );

		}

		starts[ id ] = time;
		html.push( `\n<!-- ${ id }: ${ time.toFixed( 2 ) } to ${ ( time + length ).toFixed( 2 ) } -->` );

		if ( segment.title !== undefined ) html.push( components.title( { id: `${ id }-title`, ...segment.title, start: time, duration: length }, tl ) );

		if ( text !== '' ) {

			if ( fs.existsSync( path.join( out, 'audio', id + '.wav' ) ) ) html.push( components.audio( { id: `${ id }-vo`, src: `audio/${ id }.wav`, start: time, duration: spoken } ) );

			for ( const [ i, line ] of captionLines( text, words, spoken ).entries() ) captions.push( { id: `${ id }-caption${ i }`, text: line.text, start: time + line.start, duration: line.duration } );

		}

		const file = path.join( root, 'diagrams', ( segment.diagram ?? id ) + '.js' );

		if ( fs.existsSync( file ) ) {

			const diagram = new Diagram( id, tl.view( time, id ), text, words, length );

			// a diagram that changed is loaded again by a tool that stays open
			( await import( pathToFileURL( file ).href + '?' + fs.statSync( file ).mtimeMs ) ).default( diagram );

			html.push( `<div id="${ id }" class="clip overlay" data-start="${ time.toFixed( 3 ) }" data-duration="${ length.toFixed( 3 ) }" data-track-index="8" style="z-index: 8">${ diagram.html() }</div>` );

		} else if ( segment.title === undefined ) {

			console.warn( `${ id }: no diagram, diagrams/${ segment.diagram ?? id }.js is missing.` );

		}

		time += length;

	}

	closeSection();

	// the layers: the captions and the mark can be rendered apart from the picture, to change them without it

	const brand = components.brand( { text: script.brand ?? 'ben3d.ca', duration: layer === 'brand' ? 1 : time } );
	const body = layer === 'captions' ? [] : layer === 'brand' ? [ brand ] : layer === 'picture' ? html : [ ...html, brand ];
	const length = layer === 'brand' ? 1 : time;

	if ( layer === undefined || layer === 'captions' ) body.push( ...captions.map( ( caption ) => components.caption( caption ) ) );

	fs.rmSync( target, { recursive: true, force: true } );
	fs.mkdirSync( target, { recursive: true } );

	// HyperFrames wants its media inside the project, so the audio is linked into it
	fs.mkdirSync( path.join( out, 'audio' ), { recursive: true } );
	fs.symlinkSync( path.join( out, 'audio' ), path.join( target, 'audio' ) );

	fs.writeFileSync( path.join( target, 'index.html' ), `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=${ width }, height=${ height }" />
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>
html, body { width: ${ width }px; height: ${ height }px; font-size: ${ width / 120 }px; }
${ fs.readFileSync( path.join( root, 'shared', 'explainer.css' ), 'utf8' ) }
${ layer === 'captions' || layer === 'brand' ? 'html, body { background: transparent; }' : '' }
</style>
</head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${ length.toFixed( 3 ) }" data-width="${ width }" data-height="${ height }" data-fps="${ fps }">
${ body.join( '\n' ) }
</div>
<script>
const tl = gsap.timeline( { paused: true } );
${ layer === 'captions' || layer === 'brand' ? '' : tl.lines.join( '\n' ) }
window.__timelines[ 'main' ] = tl;
tl.seek( 0 );
</script>
</body>
</html>
` );

	return { project: target, duration: time, starts, captions };

}

if ( process.argv[ 1 ] === fileURLToPath( import.meta.url ) ) {

	const { flags } = parseArgs();
	const { project, duration } = await edit( { draft: flags.draft === true, only: flags.only, layer: flags.layer } );

	console.log( `${ project } (${ ( duration / 60 ).toFixed( 1 ) } min)` );

}
