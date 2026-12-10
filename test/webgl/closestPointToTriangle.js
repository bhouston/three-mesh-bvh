import { DataTexture, FloatType, RGBAFormat, ShaderMaterial, WebGLRenderer, WebGLRenderTarget } from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { BVHShaderGLSL } from '../../src/index.js';

try {

	const renderer = new WebGLRenderer();
	const gl = renderer.getContext();
	const debugInfo = gl.getExtension( 'WEBGL_debug_renderer_info' );
	window.rendererInfo = debugInfo ? gl.getParameter( debugInfo.UNMASKED_RENDERER_WEBGL ) : gl.getParameter( gl.RENDERER );
	if ( /swiftshader|llvmpipe|lavapipe|software/i.test( window.rendererInfo ) ) {

		throw new Error( 'Software WebGL renderers are not supported by these tests.' );

	}

	// "cases" holds 12 floats per case: the point, then the three triangle vertices. Returns the
	// barycoord and the closest point from the GLSL "closestPointToTriangle" as 6 floats per case.
	window.testClosestPointToTriangle = cases => {

		const count = cases.length / 12;
		const data = new Float32Array( count * 16 );
		for ( let i = 0; i < count; i ++ ) {

			for ( let row = 0; row < 4; row ++ ) {

				data.set( cases.slice( i * 12 + row * 3, i * 12 + row * 3 + 3 ), ( row * count + i ) * 4 );

			}

		}

		const texture = new DataTexture( data, count, 4, RGBAFormat, FloatType );
		texture.needsUpdate = true;

		const target = new WebGLRenderTarget( count, 2, { type: FloatType } );
		const quad = new FullScreenQuad( new ShaderMaterial( {
			uniforms: { cases: { value: texture } },
			vertexShader: /* glsl */`
				void main() {

					gl_Position = vec4( position, 1.0 );

				}
			`,
			fragmentShader: /* glsl */`
				precision highp isampler2D;
				precision highp usampler2D;

				${ BVHShaderGLSL.common_functions }
				${ BVHShaderGLSL.bvh_struct_definitions }
				${ BVHShaderGLSL.bvh_distance_functions }

				uniform sampler2D cases;

				void main() {

					int i = int( gl_FragCoord.x );
					vec3 p = texelFetch( cases, ivec2( i, 0 ), 0 ).xyz;
					vec3 a = texelFetch( cases, ivec2( i, 1 ), 0 ).xyz;
					vec3 b = texelFetch( cases, ivec2( i, 2 ), 0 ).xyz;
					vec3 c = texelFetch( cases, ivec2( i, 3 ), 0 ).xyz;

					vec3 barycoord;
					vec3 point = closestPointToTriangle( p, a, b, c, barycoord );
					gl_FragColor = vec4( int( gl_FragCoord.y ) == 0 ? barycoord : point, 1.0 );

				}
			`,
		} ) );

		renderer.setRenderTarget( target );
		quad.render( renderer );

		const pixels = new Float32Array( count * 8 );
		renderer.readRenderTargetPixels( target, 0, 0, count, 2, pixels );

		const result = [];
		for ( let i = 0; i < count; i ++ ) {

			result.push( ...pixels.slice( i * 4, i * 4 + 3 ), ...pixels.slice( ( count + i ) * 4, ( count + i ) * 4 + 3 ) );

		}

		return result;

	};

	window.ready = true;

} catch ( error ) {

	window.initError = error.message;
	console.error( error );

}
