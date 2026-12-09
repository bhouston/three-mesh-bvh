import { getBounds } from './computeBoundsUtils.js';
import { getOptimalSplit } from './splitUtils.js';
import { BYTES_PER_NODE, UINT32_PER_NODE, IS_LEAFNODE_FLAG, FLOAT32_EPSILON, PRIMITIVE_INTERSECT_COST, TRAVERSAL_COST } from '../Constants.js';

// the planes tested for a spatial split are the sides of this many bins along each axis
const BIN_COUNT = 16;

// A spatial split is only tried where the children of the object split overlap by more than this
// fraction of the surface area of the root, and only taken if it costs this much less than the
// object split, which keeps the references added to where they pay off.
const OVERLAP_THRESHOLD = 1e-3;
const MIN_GAIN = 0.985;

// The references that the splits can add, as a fraction of the primitive count. A node that has
// used its share up is split by object only.
const EXTRA_REFERENCES = 0.5;

const MAX_POINTER = Math.pow( 2, 32 );

const _nodeBounds = /* @__PURE__ */ new Float32Array( 6 );
const _centroidBounds = /* @__PURE__ */ new Float32Array( 6 );
const _leftBounds = /* @__PURE__ */ new Float64Array( 6 );
const _rightBounds = /* @__PURE__ */ new Float64Array( 6 );
const _clipBounds = /* @__PURE__ */ new Float64Array( 6 );
const _vertices = /* @__PURE__ */ new Float64Array( 9 );
const _binBounds = /* @__PURE__ */ new Float64Array( BIN_COUNT * 6 );
const _binRightBounds = /* @__PURE__ */ new Float64Array( BIN_COUNT * 6 );
const _binEntries = /* @__PURE__ */ new Int32Array( BIN_COUNT );
const _binExits = /* @__PURE__ */ new Int32Array( BIN_COUNT );
const _spatialSplit = { axis: - 1, bin: 0, cost: Infinity, leftCount: 0, rightCount: 0 };

function makeEmpty( bounds, offset = 0 ) {

	bounds[ offset ] = bounds[ offset + 1 ] = bounds[ offset + 2 ] = Infinity;
	bounds[ offset + 3 ] = bounds[ offset + 4 ] = bounds[ offset + 5 ] = - Infinity;

}

function expandByPoint( bounds, x, y, z ) {

	if ( x < bounds[ 0 ] ) bounds[ 0 ] = x;
	if ( y < bounds[ 1 ] ) bounds[ 1 ] = y;
	if ( z < bounds[ 2 ] ) bounds[ 2 ] = z;
	if ( x > bounds[ 3 ] ) bounds[ 3 ] = x;
	if ( y > bounds[ 4 ] ) bounds[ 4 ] = y;
	if ( z > bounds[ 5 ] ) bounds[ 5 ] = z;

}

// expands the min / max bounds at "offset" of "target" by the min / max bounds at "sourceOffset" of "source"
function expandByBounds( target, offset, source, sourceOffset = 0 ) {

	for ( let d = 0; d < 3; d ++ ) {

		if ( source[ sourceOffset + d ] < target[ offset + d ] ) target[ offset + d ] = source[ sourceOffset + d ];
		if ( source[ sourceOffset + d + 3 ] > target[ offset + d + 3 ] ) target[ offset + d + 3 ] = source[ sourceOffset + d + 3 ];

	}

}

// half the surface area of the min / max bounds at "offset", or 0 if they are empty
function halfArea( bounds, offset = 0 ) {

	const d0 = bounds[ offset + 3 ] - bounds[ offset ];
	const d1 = bounds[ offset + 4 ] - bounds[ offset + 1 ];
	const d2 = bounds[ offset + 5 ] - bounds[ offset + 2 ];
	return d0 < 0 ? 0 : d0 * d1 + d1 * d2 + d2 * d0;

}

// Sets "target" to the bounds of the part of the triangle "vertices" between the planes "min" and
// "max" on "axis" and within the center / half extent bounds at "boundsOffset" of "bounds", which
// hold the part of the triangle that the reference covers. Returns false if that part is empty.
function clipTriangle( vertices, axis, min, max, bounds, boundsOffset, target ) {

	makeEmpty( target );
	for ( let e = 0; e < 3; e ++ ) {

		const a = 3 * e;
		const b = 3 * ( ( e + 1 ) % 3 );
		const pa = vertices[ a + axis ];
		const pb = vertices[ b + axis ];
		if ( pa >= min && pa <= max ) {

			expandByPoint( target, vertices[ a ], vertices[ a + 1 ], vertices[ a + 2 ] );

		}

		// the points where the edge crosses the planes
		for ( let p = 0; p < 2; p ++ ) {

			const plane = p === 0 ? min : max;
			if ( ( pa < plane ) !== ( pb < plane ) ) {

				const t = ( plane - pa ) / ( pb - pa );
				_point[ 0 ] = vertices[ a ] + t * ( vertices[ b ] - vertices[ a ] );
				_point[ 1 ] = vertices[ a + 1 ] + t * ( vertices[ b + 1 ] - vertices[ a + 1 ] );
				_point[ 2 ] = vertices[ a + 2 ] + t * ( vertices[ b + 2 ] - vertices[ a + 2 ] );
				_point[ axis ] = plane;
				expandByPoint( target, _point[ 0 ], _point[ 1 ], _point[ 2 ] );

			}

		}

	}

	for ( let d = 0; d < 3; d ++ ) {

		const center = bounds[ boundsOffset + 2 * d ];
		const half = bounds[ boundsOffset + 2 * d + 1 ];
		if ( center - half > target[ d ] ) target[ d ] = center - half;
		if ( center + half < target[ d + 3 ] ) target[ d + 3 ] = center + half;
		if ( target[ d ] > target[ d + 3 ] ) return false;

	}

	return true;

}

const _point = /* @__PURE__ */ new Float64Array( 3 );

// writes min / max bounds as the center / half extent bounds of a reference, padded as the bounds
// of the primitives are so they still hold as 32 bit floats
function writeReferenceBounds( source, target, offset ) {

	for ( let d = 0; d < 3; d ++ ) {

		const min = source[ d ];
		const half = ( source[ d + 3 ] - min ) / 2;
		target[ offset + 2 * d ] = min + half;
		target[ offset + 2 * d + 1 ] = half + ( Math.abs( min ) + half ) * FLOAT32_EPSILON;

	}

}

// Builds a tree that also splits nodes spatially, as in "Spatial Splits in Bounding Volume
// Hierarchies" by Stich et al: a primitive that straddles the plane of such a split is referenced by
// both children, each with the bounds of its part of the primitive. Needs an indirect bvh, whose
// indirect buffer is replaced by one with every reference of the leaves.
//
// The references are split in place. A node owns the references in [ begin, end ) and the unused
// ones up to "limit", which its children share out.
export function buildSpatialTree( bvh, options ) {

	const {
		maxDepth,
		verbose,
		targetLeafSize,
		strategy,
		primitiveIntersectCost = PRIMITIVE_INTERSECT_COST,
		onProgress,
		useSharedArrayBuffer = false,
	} = options;

	if ( ! bvh.indirect || ! bvh.writePrimitiveVertices ) {

		throw new Error( 'BVH: The "spatialSplits" option is only supported by MeshBVH.' );

	}

	const count = bvh._indirectBuffer.length;
	const capacity = count + Math.ceil( count * EXTRA_REFERENCES );

	// the primitive and the center / half extent bounds of each reference, and the right side of
	// the split in progress
	const primitives = new Uint32Array( capacity );
	const bounds = new Float32Array( 6 * capacity );
	const rightPrimitives = new Uint32Array( capacity );
	const rightBounds = new Float32Array( 6 * capacity );
	primitives.set( bvh._indirectBuffer );
	bounds.offset = 0;
	bvh.computePrimitiveBounds( 0, count, bounds );

	const BufferConstructor = useSharedArrayBuffer ? SharedArrayBuffer : ArrayBuffer;
	const buffer = new BufferConstructor( BYTES_PER_NODE * Math.max( 1, 2 * capacity - 1 ) );
	const float32Array = new Float32Array( buffer );
	const uint32Array = new Uint32Array( buffer );
	const uint16Array = new Uint16Array( buffer );
	let nodeCount = 0;
	let referenceCount = 0;
	let reachedMaxDepth = false;

	getBounds( bounds, 0, count, _nodeBounds, _centroidBounds );
	const rootArea = halfArea( _nodeBounds );
	splitNode( 0, count, capacity, 0 );

	// the references of the leaves, in the order of the leaves
	const IndirectConstructor = bvh._indirectBuffer.constructor;
	const indirectBuffer = new IndirectConstructor( new BufferConstructor( referenceCount * IndirectConstructor.BYTES_PER_ELEMENT ) );
	indirectBuffer.set( primitives.subarray( 0, referenceCount ) );
	bvh._indirectBuffer = indirectBuffer;
	bvh._repeatedPrimitives = referenceCount > count;

	return buffer.slice( 0, nodeCount * BYTES_PER_NODE );

	// the leaves are written in order, so their references are packed to the front as they are
	function writeLeaf( node32, begin, end ) {

		const node16 = node32 * 2;
		primitives.copyWithin( referenceCount, begin, end );
		uint32Array[ node32 + 6 ] = referenceCount;
		uint16Array[ node16 + 14 ] = end - begin;
		uint16Array[ node16 + 15 ] = IS_LEAFNODE_FLAG;
		referenceCount += end - begin;
		if ( onProgress ) {

			onProgress( Math.min( referenceCount / count, 1 ) );

		}

	}

	function getBin( value, min, scale ) {

		const bin = ~ ~ ( ( value - min ) * scale );
		return bin < 0 ? 0 : bin >= BIN_COUNT ? BIN_COUNT - 1 : bin;

	}

	// Sets "_spatialSplit" to the plane with the lowest surface area heuristic cost out of the sides
	// of the bins on every axis, with the references each side of it would get.
	function findSpatialSplit( begin, end, nodeArea ) {

		const split = _spatialSplit;
		split.axis = - 1;
		split.cost = Infinity;
		for ( let a = 0; a < 3; a ++ ) {

			const min = _nodeBounds[ a ];
			const width = ( _nodeBounds[ a + 3 ] - min ) / BIN_COUNT;
			if ( ! ( width > 0 ) ) continue;

			const scale = 1 / width;
			_binEntries.fill( 0 );
			_binExits.fill( 0 );
			for ( let b = 0; b < BIN_COUNT; b ++ ) {

				makeEmpty( _binBounds, 6 * b );

			}

			// a reference adds the bounds of its part within each bin it reaches
			for ( let i = begin; i < end; i ++ ) {

				const i6 = 6 * i;
				const first = getBin( bounds[ i6 + 2 * a ] - bounds[ i6 + 2 * a + 1 ], min, scale );
				const last = getBin( bounds[ i6 + 2 * a ] + bounds[ i6 + 2 * a + 1 ], min, scale );
				_binEntries[ first ] ++;
				_binExits[ last ] ++;
				if ( first === last ) {

					for ( let d = 0; d < 3; d ++ ) {

						_clipBounds[ d ] = bounds[ i6 + 2 * d ] - bounds[ i6 + 2 * d + 1 ];
						_clipBounds[ d + 3 ] = bounds[ i6 + 2 * d ] + bounds[ i6 + 2 * d + 1 ];

					}

					expandByBounds( _binBounds, 6 * first, _clipBounds );
					continue;

				}

				bvh.writePrimitiveVertices( primitives[ i ], _vertices );
				for ( let b = first; b <= last; b ++ ) {

					if ( clipTriangle( _vertices, a, min + b * width, min + ( b + 1 ) * width, bounds, i6, _clipBounds ) ) {

						expandByBounds( _binBounds, 6 * b, _clipBounds );

					}

				}

			}

			// the bounds of the bins from each one to the last
			makeEmpty( _binRightBounds, 6 * ( BIN_COUNT - 1 ) );
			for ( let b = BIN_COUNT - 1; b >= 0; b -- ) {

				if ( b < BIN_COUNT - 1 ) _binRightBounds.copyWithin( 6 * b, 6 * ( b + 1 ), 6 * ( b + 2 ) );
				expandByBounds( _binRightBounds, 6 * b, _binBounds, 6 * b );

			}

			makeEmpty( _leftBounds );
			let leftCount = 0;
			let rightCount = end - begin;
			for ( let b = 0; b < BIN_COUNT - 1; b ++ ) {

				expandByBounds( _leftBounds, 0, _binBounds, 6 * b );
				leftCount += _binEntries[ b ];
				rightCount -= _binExits[ b ];
				if ( leftCount === 0 || rightCount === 0 ) continue;

				const cost = TRAVERSAL_COST + primitiveIntersectCost * (
					halfArea( _leftBounds ) * leftCount + halfArea( _binRightBounds, 6 * ( b + 1 ) ) * rightCount
				) / nodeArea;
				if ( cost < split.cost ) {

					split.axis = a;
					split.bin = b;
					split.cost = cost;
					split.leftCount = leftCount;
					split.rightCount = rightCount;

				}

			}

		}

	}

	// writes the node whose bounds are in "_nodeBounds" and either splits it or makes it a leaf
	function splitNode( begin, end, limit, depth ) {

		const nodeIndex = nodeCount ++;
		const node32 = nodeIndex * UINT32_PER_NODE;
		const count = end - begin;
		float32Array.set( _nodeBounds, node32 );

		if ( ! reachedMaxDepth && depth >= maxDepth ) {

			reachedMaxDepth = true;
			if ( verbose ) {

				console.warn( `BVH: Max depth of ${ maxDepth } reached when generating BVH. Consider increasing maxDepth.` );

			}

		}

		if ( count <= targetLeafSize || depth >= maxDepth ) {

			writeLeaf( node32, begin, end );
			return;

		}

		// the object split, the cost of it and how much its children overlap
		const nodeArea = halfArea( _nodeBounds );
		let { axis, pos } = getOptimalSplit( _nodeBounds, _centroidBounds, bounds, begin, count, strategy, primitiveIntersectCost );
		// a node that no object split pays off for overlaps itself
		let cost = primitiveIntersectCost * count;
		let overlap = nodeArea;
		if ( axis !== - 1 ) {

			makeEmpty( _leftBounds );
			makeEmpty( _rightBounds );
			let leftCount = 0;
			for ( let i = begin; i < end; i ++ ) {

				const i6 = 6 * i;
				const isLeft = bounds[ i6 + 2 * axis ] < pos;
				const target = isLeft ? _leftBounds : _rightBounds;
				leftCount += isLeft ? 1 : 0;
				for ( let d = 0; d < 3; d ++ ) {

					const min = bounds[ i6 + 2 * d ] - bounds[ i6 + 2 * d + 1 ];
					const max = bounds[ i6 + 2 * d ] + bounds[ i6 + 2 * d + 1 ];
					if ( min < target[ d ] ) target[ d ] = min;
					if ( max > target[ d + 3 ] ) target[ d + 3 ] = max;

				}

			}

			if ( leftCount === 0 || leftCount === count ) {

				axis = - 1;

			} else {

				cost = TRAVERSAL_COST + primitiveIntersectCost * (
					halfArea( _leftBounds ) * leftCount + halfArea( _rightBounds ) * ( count - leftCount )
				) / nodeArea;

				for ( let d = 0; d < 3; d ++ ) {

					_clipBounds[ d ] = Math.max( _leftBounds[ d ], _rightBounds[ d ] );
					_clipBounds[ d + 3 ] = Math.min( _leftBounds[ d + 3 ], _rightBounds[ d + 3 ] );

				}

				overlap = Math.min( _clipBounds[ 3 ] - _clipBounds[ 0 ], _clipBounds[ 4 ] - _clipBounds[ 1 ], _clipBounds[ 5 ] - _clipBounds[ 2 ] ) < 0 ? 0 : halfArea( _clipBounds );

			}

		}

		// the spatial split, taken if it costs less and its references fit
		const objectAxis = axis;
		const objectPos = pos;
		let spatialBin = - 1;
		if ( limit > end && nodeArea > 0 && overlap > OVERLAP_THRESHOLD * rootArea ) {

			findSpatialSplit( begin, end, nodeArea );

			const split = _spatialSplit;
			if ( split.cost < cost * MIN_GAIN && split.leftCount + split.rightCount - count <= limit - end ) {

				axis = split.axis;
				spatialBin = split.bin;

			}

		}

		if ( axis === - 1 ) {

			writeLeaf( node32, begin, end );
			return;

		}

		// Move the references of the left child to the front and those of the right child aside. A
		// reference that straddles the plane of a spatial split is clipped to each side of it.
		// ponytail: every straddling reference is split, add the reference unsplitting of the paper if
		// the references added need to come down
		let left = begin;
		let right = 0;
		if ( spatialBin !== - 1 ) {

			const min = _nodeBounds[ axis ];
			const max = _nodeBounds[ axis + 3 ];
			const width = ( max - min ) / BIN_COUNT;
			const scale = 1 / width;
			pos = min + ( spatialBin + 1 ) * width;
			for ( let i = begin; i < end; i ++ ) {

				const i6 = 6 * i;
				const primitive = primitives[ i ];
				let inLeft = getBin( bounds[ i6 + 2 * axis ] - bounds[ i6 + 2 * axis + 1 ], min, scale ) <= spatialBin;
				let inRight = getBin( bounds[ i6 + 2 * axis ] + bounds[ i6 + 2 * axis + 1 ], min, scale ) > spatialBin;
				if ( inLeft && inRight ) {

					bvh.writePrimitiveVertices( primitive, _vertices );
					inLeft = clipTriangle( _vertices, axis, min, pos, bounds, i6, _leftBounds );
					inRight = clipTriangle( _vertices, axis, pos, max, bounds, i6, _rightBounds );
					if ( inLeft && inRight ) {

						writeReferenceBounds( _rightBounds, rightBounds, 6 * right );
						rightPrimitives[ right ++ ] = primitive;
						writeReferenceBounds( _leftBounds, bounds, 6 * left );
						primitives[ left ++ ] = primitive;
						continue;

					}

				}

				if ( inRight ) {

					rightBounds.set( bounds.subarray( i6, i6 + 6 ), 6 * right );
					rightPrimitives[ right ++ ] = primitive;

				} else {

					bounds.copyWithin( 6 * left, i6, i6 + 6 );
					primitives[ left ++ ] = primitive;

				}

			}

			// Clipping can leave every reference on one side. None is split then, so put them back as
			// they were and split by object.
			if ( left === begin || right === 0 ) {

				bounds.set( rightBounds.subarray( 0, 6 * right ), 6 * begin );
				primitives.set( rightPrimitives.subarray( 0, right ), begin );
				left = begin;
				right = 0;
				spatialBin = - 1;
				axis = objectAxis;
				pos = objectPos;
				if ( axis === - 1 ) {

					writeLeaf( node32, begin, end );
					return;

				}

			}

		}

		if ( spatialBin === - 1 ) {

			// a primitive whose center lies on the plane goes to the right, as the split expects
			for ( let i = begin; i < end; i ++ ) {

				const i6 = 6 * i;
				if ( bounds[ i6 + 2 * axis ] < pos ) {

					bounds.copyWithin( 6 * left, i6, i6 + 6 );
					primitives[ left ++ ] = primitives[ i ];

				} else {

					rightBounds.set( bounds.subarray( i6, i6 + 6 ), 6 * right );
					rightPrimitives[ right ++ ] = primitives[ i ];

				}

			}

		}

		// the children share the unused references out by their size
		const leftEnd = left;
		const rightCount = right;
		const free = limit - leftEnd - rightCount;
		const rightBegin = leftEnd + Math.floor( free * ( leftEnd - begin ) / ( leftEnd - begin + rightCount ) );
		const rightEnd = rightBegin + rightCount;
		bounds.set( rightBounds.subarray( 0, 6 * rightCount ), 6 * rightBegin );
		primitives.set( rightPrimitives.subarray( 0, rightCount ), rightBegin );

		uint32Array[ node32 + 7 ] = axis;

		// the left child directly follows this node
		getBounds( bounds, begin, leftEnd - begin, _nodeBounds, _centroidBounds );
		splitNode( begin, leftEnd, rightBegin, depth + 1 );

		// the right child follows the left subtree, stored as an offset relative to this node
		const relativeRightIndex = nodeCount - nodeIndex;
		if ( relativeRightIndex > MAX_POINTER ) {

			throw new Error( 'MeshBVH: Cannot store relative child node offset greater than 32 bits.' );

		}

		uint32Array[ node32 + 6 ] = relativeRightIndex;

		getBounds( bounds, rightBegin, rightCount, _nodeBounds, _centroidBounds );
		splitNode( rightBegin, rightEnd, limit, depth + 1 );

	}

}
