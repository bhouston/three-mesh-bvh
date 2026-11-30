/** @import { StructTypeNode } from 'three/webgpu' */
/** @import { BVHComputeData } from '../BVHComputeData.js' */
import { wgslTagCode, wgslTagFn } from '../nodes/WGSLTagFnNode.js';
import { bvhNodeStruct, bvhNodeBoundsStruct } from '../tsl/structs.js';
import { nodeHitMask } from './rayShapecastUtils.js';
import { BVH_STACK_DEPTH } from '../tsl/constants.js';
import { NOT_INTERSECTED, STOP_TRAVERSAL } from '../../core/Constants.js';

// returns the bounds of one child of a node
const childBox = wgslTagFn/* wgsl */`
	fn bvh_childBox( node: ${ bvhNodeStruct }, i: u32 ) -> ${ bvhNodeBoundsStruct } {

		// the quantization step of each axis is a power of two
		let exponents = ( vec3u( node.exponents ) >> vec3u( 0u, 8u, 16u ) ) & vec3u( 0xffu );
		let scale = bitcast<vec3f>( exponents << vec3u( 23u ) );
		let shift = 8u * ( i & 3u );

		var result: ${ bvhNodeBoundsStruct };
		for ( var c = 0u; c < 3u; c ++ ) {

			let quantizedMin = ( node.lo[ 2u * c + ( i >> 2u ) ] >> shift ) & 0xffu;
			let quantizedMax = ( node.hi[ 2u * c + ( i >> 2u ) ] >> shift ) & 0xffu;
			result.min[ c ] = node.origin[ c ] + f32( quantizedMin ) * scale[ c ];
			result.max[ c ] = node.origin[ c ] + f32( quantizedMax ) * scale[ c ];

		}

		return result;

	}
`;

/**
 * Builds a WGSL shapecast function that traverses the TLAS and per-cluster BLAS in a single
 * merged stack/loop for a custom shape type. The returned function signature is:
 * `fn name( shape: ShapeStruct[, result: ptr<function, ResultStruct>] ) -> bool`
 *
 * @private
 * @param {BVHComputeData} bvhData - The compute data whose storage buffers are referenced.
 * @param {Object} options
 * @param {string} [options.name] - Function name. Defaults to a random identifier.
 * @param {StructTypeNode} options.shapeStruct - TSL struct or definition describing the query shape.
 * @param {StructTypeNode|null} [options.resultStruct] - TSL struct for the accumulated result, or null.
 * @param {Function|null} [options.prefixFn] - function node that runs before the bvh traversal - useful for resetting or initializing necessary module variables.
 * @param {Function} [options.intersectsBoundsFn] - function node testing the shape against a BVH node's bounds.
 * @param {Function|null} [options.boundsDistanceFn] - function node returning the distance from the shape to a BVH node's bounds, or
 * a negative value if they are not intersected. Replaces `intersectsBoundsFn` and traverses the nearest bounds first.
 * @param {Function|null} [options.nodeHitsFn] - function node returning the hit mask of a `BVHNode` for the shape as a `u32`,
 * called with the shape, the node, the inverted octant of the shape in each byte and the result. `nodeHitMask` builds the mask
 * of four children. Replaces `boundsDistanceFn` where the tests can be vectorized or made against the quantized bounds.
 * @param {Function|null} [options.octantFn] - function node returning the octant the shape travels towards as a `u32` with a bit
 * set per axis it travels down, x in bit 2, which traverses the children of a node roughly nearest first. They are traversed in
 * the order they are stored without it.
 * @param {Function} options.intersectRangeFn - function node testing a leaf triangle range, called with the shape,
 * the range's triangle offset and count, the "indexOffset" and "attributesOffset" of the geometry being traversed
 * to pass to `fns.getTriangleIndices` and `fns.getVertexPosition`, and the result.
 * Returns `NOT_INTERSECTED` (0), `INTERSECTED` (1), or `STOP_TRAVERSAL` (3, a hit that ends the entire traversal
 * after running `transformResultFn` and `resetShapeFn`). Boolean returns remain supported: false misses and true hits without stopping.
 * @param {Function|null} [options.transformShapeFn] - function node that transforms the shape into object local space.
 * Returns whether to traverse the object. When returning false the shape and any per-object state must be left
 * untouched, since `resetShapeFn` is not called for a skipped object.
 * @param {Function|null} [options.transformResultFn] - function node that transforms a hit result back to world space.
 * @param {Function|null} [options.resetShapeFn] - function node called after each BLAS traversal to reset any per-object state set by `transformShapeFn`.
 * @returns {Function} TSL function node for the traversal.
 */
export function getShapecastFn( bvhData, options ) {

	// TODO: test with and verify use with TSL Fn - both passing them as arguments,
	// calling the function from a TSL Fn.
	// TODO: revisit the semantics and mental model of "transformShapeFn" and "transformResultFn".
	// Are they "before" and "after" hooks? Should they include words implying a direction of transform?
	// eg "toLocal" / "toWorld"?
	const {
		name = `bvh_shapecast_fn_${ Math.random().toString( 36 ).substring( 2, 7 ) }`,
		shapeStruct,
		resultStruct = null,

		prefixFn = null,
		intersectsBoundsFn = null,
		boundsDistanceFn = null,
		nodeHitsFn = null,
		octantFn = null,
		intersectRangeFn,
		intersectPrimitiveFn = null,
		transformShapeFn = null,
		transformResultFn = null,
		resetShapeFn = null,
	} = options;

	// these are proxy nodes, so they can be referenced before the storage buffers exist
	const { nodes, objects } = bvhData.storage;

	let prefixSnippet = '';
	if ( prefixFn ) {

		prefixSnippet = wgslTagCode/* wgsl */`${ prefixFn }();`;

	}

	// handle optional functions
	let transformResultSnippet = '';
	if ( transformResultFn ) {

		transformResultSnippet = wgslTagCode/* wgsl */`${ transformResultFn }( result, objectIndex );`;

	}

	let transformShapeSnippet = '';
	if ( transformShapeFn ) {

		transformShapeSnippet = wgslTagCode/* wgsl */`enterObject = ${ transformShapeFn }( &localShape, objectIndex );`;

	}

	let resetShapeSnippet = '';
	if ( resetShapeFn ) {

		resetShapeSnippet = wgslTagCode/* wgsl */`${ resetShapeFn }( objectIndex );`;

	}

	const resultPtrSnippet = resultStruct ? wgslTagCode/* wgsl */`result: ptr<function, ${ resultStruct }>` : '';
	const resultArg = resultStruct ? 'result' : '';

	const { geometry } = bvhData.storage;

	// The hit mask of a node: a bit per child node that the shape intersects in the top byte and a
	// bit per primitive of the leaves that it intersects below. "nodeHitsFn" reads the quantized
	// bounds itself. The names are prefixed so they cannot shadow the callbacks.
	let hitsSnippet;
	if ( nodeHitsFn ) {

		hitsSnippet = wgslTagCode/* wgsl */`let bvh_hitmask = ${ nodeHitsFn }( localShape, node, octinv4, ${ resultArg } );`;

	} else {

		const isHit = boundsDistanceFn ?
			wgslTagCode/* wgsl */`${ boundsDistanceFn }( localShape, bvh_box, ${ resultArg } ) >= 0.0` :
			wgslTagCode/* wgsl */`${ intersectsBoundsFn }( localShape, bvh_box, ${ resultArg } ) != 0u`;

		hitsSnippet = wgslTagCode/* wgsl */`
			var bvh_hitmask = 0u;
			for ( var bvh_h = 0u; bvh_h < 2u; bvh_h ++ ) {

				var bvh_isHit = vec4<bool>( false );
				for ( var bvh_i = 0u; bvh_i < 4u; bvh_i ++ ) {

					let bvh_box = ${ childBox }( node, 4u * bvh_h + bvh_i );
					if ( bvh_box.min[ 0 ] <= bvh_box.max[ 0 ] ) {

						bvh_isHit[ bvh_i ] = ${ isHit };

					}

				}

				bvh_hitmask |= ${ nodeHitMask }( node.childMeta[ bvh_h ], octinv4, bvh_isHit );

			}
		`;

	}

	// a leaf is tested one primitive at a time, from the bits of the hit mask
	const primitiveSnippet = intersectPrimitiveFn ?
		wgslTagCode/* wgsl */`${ intersectPrimitiveFn }( localShape, tgroup.x + primitiveIndex, indexOffset, attributesOffset, ${ resultArg } )` :
		wgslTagCode/* wgsl */`${ intersectRangeFn }( localShape, tgroup.x + primitiveIndex, 1u, indexOffset, attributesOffset, ${ resultArg } )`;

	// the inverted octant of the shape in each byte, as the hit mask orders the child nodes by it
	const octinvSnippet = octantFn ? wgslTagCode/* wgsl */`( 7u - ${ octantFn }( localShape ) ) * 0x01010101u` : '0x07070707u';

	// The traversal is that of "traverse_cwbvh" of tinybvh, itself based on the CUDA code of
	// "Efficient Incoherent Ray Traversal on GPUs Through Compressed Wide BVHs" by Ylitie et al.,
	// extended to the TLAS: the primitives of a TLAS node are the objects, each entered at a node of
	// its BLAS with the shape in its local space. The TLAS and the BLAS are traversed with a single
	// shared stack and loop, keeping SIMD lanes converged instead of recursing into a separate BLAS fn.
	const tlasFn = wgslTagFn/* wgsl */`
		// fn
		fn ${ name }( shape: ${ shapeStruct }, ${ resultPtrSnippet } ) -> bool {

			${ prefixSnippet }

			var didHit = false;

			// The group of child nodes being traversed is the index of the first child of their node
			// in x, and in y a bit per child still to traverse in the top byte above the bits of the
			// children that are nodes. It starts as the root. The group of primitives is the first
			// primitive of the node in x and a bit per primitive still to test in y. The stack holds
			// one entry per node with children still to traverse: its index above their bits.
			var isTLAS = true;
			var ngroup = vec2u( 0u, 0x80000000u );
			var tgroup = vec2u( 0u );
			var parentNode = 0u;
			var pointer: i32 = - 1;
			var stack: array<u32, ${ BVH_STACK_DEPTH }>;

			var blasDidHit: bool = false;
			var objectIndex: u32 = 0;
			var indexOffset: u32 = 0;
			var attributesOffset: u32 = 0;
			var localShape: ${ shapeStruct } = shape;
			var octinv4 = ${ octinvSnippet };

			// the groups and the stack depth of the TLAS, which it resumes at once a BLAS is complete
			var tlasNgroup = vec2u( 0u );
			var tlasTgroup = vec2u( 0u );
			var tlasParentNode = 0u;
			var tlasReset: i32 = 0;

			loop {

				// test the primitives of the leaves of the current node that are intersected
				if ( isTLAS ) {

					while ( tgroup.y != 0u ) {

						// a primitive is the node of the cluster subtree, which is the BLAS entry
						// node, and its object index
						let primitiveIndex = firstLeadingBit( tgroup.y );
						tgroup.y &= ~ ( 1u << primitiveIndex );

						let entryNode = ${ geometry }[ tgroup.x + 2u * primitiveIndex ];
						objectIndex = ${ geometry }[ tgroup.x + 2u * primitiveIndex + 1u ];

						let objectRecord = ${ objects }[ objectIndex ];
						if ( objectRecord.visible != 0u ) {

							// Transform shape into object local space. A hook that returns false leaves
							// the shape and any per-object state untouched so the TLAS walk continues as is.
							var enterObject = true;
							localShape = shape;
							${ transformShapeSnippet }

							if ( enterObject ) {

								tlasNgroup = ngroup;
								tlasTgroup = tgroup;
								tlasParentNode = parentNode;
								tlasReset = pointer;
								isTLAS = false;
								blasDidHit = false;

								// where the object's geometry starts, passed to the range function
								indexOffset = objectRecord.indexOffset;
								attributesOffset = objectRecord.attributesOffset;

								octinv4 = ${ octinvSnippet };
								ngroup = vec2u( entryNode, 0x80000000u );
								tgroup = vec2u( 0u );
								break;

							}

						}

					}

				} else {

					while ( tgroup.y != 0u ) {

						let primitiveIndex = firstLeadingBit( tgroup.y );
						tgroup.y &= ~ ( 1u << primitiveIndex );

						// Cast bool callbacks to u32 to preserve their existing hit / miss behavior.
						let rangeResult = u32( ${ primitiveSnippet } );
						blasDidHit = rangeResult != ${ NOT_INTERSECTED }u || blasDidHit;
						if ( rangeResult == ${ STOP_TRAVERSAL }u ) {

							${ transformResultSnippet }
							${ resetShapeSnippet }
							return true;

						}

					}

				}

				// no child node of the current node is left
				if ( ngroup.y <= 0x00ffffffu ) {

					// The cluster's BLAS is complete. Finalize the cluster that was just traversed
					// and resume the TLAS at the other primitives and child nodes of its node.
					if ( ! isTLAS && tlasReset == pointer ) {

						if ( blasDidHit ) {

							blasDidHit = false;
							didHit = true;
							${ transformResultSnippet }

						}

						${ resetShapeSnippet }

						// Nothing of the TLAS is left in most cases, and the traversal ends here. The
						// rays of a group leave their objects at different steps, so resuming the TLAS
						// below is done once per ray rather than once per group.
						if ( tlasReset < 0 && tlasNgroup.y <= 0x00ffffffu && tlasTgroup.y == 0u ) {

							break;

						}

						objectIndex = 0;
						isTLAS = true;
						localShape = shape;
						octinv4 = ${ octinvSnippet };
						ngroup = tlasNgroup;
						tgroup = tlasTgroup;
						parentNode = tlasParentNode;
						continue;

					}

					// check if we've finished all nodes on the stack (or overrun the stack)
					if ( pointer < 0 || pointer >= i32( ${ BVH_STACK_DEPTH } ) ) {

						break;

					}

					// the node on top of the stack gives back the rest of its group
					let entry = stack[ pointer ];
					pointer = pointer - 1;
					parentNode = entry >> 8u;
					ngroup.x = ${ nodes }[ parentNode ].childBase;
					ngroup.y = ( ( entry & 255u ) << 24u ) | ( ${ nodes }[ parentNode ].exponents >> 24u );

				}

				// traverse the first child node of the group and leave the others on the stack
				let imask = ngroup.y;
				let childBitIndex = firstLeadingBit( ngroup.y );
				ngroup.y &= ~ ( 1u << childBitIndex );
				if ( ngroup.y > 0x00ffffffu ) {

					pointer = pointer + 1;
					stack[ pointer ] = ( parentNode << 8u ) | ( ngroup.y >> 24u );

				}

				// its index is that of the first child plus the child nodes in the slots below its own
				let slotIndex = ( childBitIndex - 24u ) ^ ( octinv4 & 255u );
				let nodeIndex = ngroup.x + countOneBits( imask & ~ ( 0xffffffffu << slotIndex ) );
				let node = ${ nodes }[ nodeIndex ];
				${ hitsSnippet }
				parentNode = nodeIndex;
				ngroup = vec2u( node.childBase, ( bvh_hitmask & 0xff000000u ) | ( node.exponents >> 24u ) );
				tgroup = vec2u( node.primitiveBase, bvh_hitmask & 0x00ffffffu );

			}

			return didHit;

		}
	`;

	tlasFn.outputType = resultStruct;
	tlasFn.functionName = name;

	return tlasFn;

}
