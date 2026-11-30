import { StructTypeNode } from 'three/webgpu';

export const bvhNodeBoundsStruct = new StructTypeNode( {
	min: 'array<f32, 3>',
	max: 'array<f32, 3>',
}, 'BVHBoundingBox' );
bvhNodeBoundsStruct.getLength = () => 6;

// A node is the compressed wide node of "BVH8_CWBVH" of tinybvh. It stores the bounds of its eight
// children, so they are tested where the node is fetched, quantized to 8 bits per axis: a child spans
// "origin + bounds * 2 ^ exponent". "exponents" holds the biased exponent of each axis and, in its
// top byte, a bit per child that is a node. The child nodes follow each other from "childBase" and the
// primitives of the leaf children from "primitiveBase". "meta" holds a byte per child: 0 for an unused
// child, "0x20 | ( 24 + slot )" for a node, and for a leaf its primitive count in unary above the
// offset of its first primitive. "lo" and "hi" hold the minimums and maximums of the eight children
// per pair of words, on x, y and z, and an unused child has a minimum above its maximum.
export const bvhNodeStruct = new StructTypeNode( {
	origin: 'vec3f',
	exponents: 'uint',
	childBase: 'uint',
	primitiveBase: 'uint',
	childMeta: 'array<u32, 2>',
	lo: 'array<u32, 6>',
	hi: 'array<u32, 6>',
}, 'BVHNode' );
bvhNodeStruct.getLength = () => 20;

// "indexOffset" and "attributesOffset" are where the object's geometry index and vertex attributes
// start in the geometry buffer, in 32-bit words. Triangle and vertex indices are relative to them.
export const objectRecordStruct = new StructTypeNode( {
	matrixWorld: 'mat4x4f',
	inverseMatrixWorld: 'mat4x4f',
	visible: 'uint',
	indexOffset: 'uint',
	attributesOffset: 'uint',
	_alignment0: 'uint',
}, 'ObjectRecord' );


/**
 * WGSL struct node representing a ray with an origin, direction, and maximum trace distance.
 * Used as the input to BVH traversal and intersection functions. Traversal ignores hits at or
 * beyond "maxDist", and a value of 0 (the zero-initialized default) means unbounded.
 * @type {StructTypeNode}
 * @section TSL Structs
 */
export const rayStruct = new StructTypeNode( {
	origin: 'vec3f',
	direction: 'vec3f',
	maxDist: 'float',
}, 'Ray' );

/**
 * WGSL struct node describing a ray–triangle intersection result, including barycentric
 * coordinates, world-space normal, hit distance, face side, triangle indices, and the
 * object index within the TLAS.
 * @type {StructTypeNode}
 * @section TSL Structs
 */
export const rayIntersectionResultStruct = new StructTypeNode( {
	indices: 'vec4u',
	normal: 'vec3f',
	didHit: 'bool',
	barycoord: 'vec3f',
	objectIndex: 'uint',
	side: 'float',
	dist: 'float',
}, 'IntersectionResult' );

/**
 * WGSL struct node describing a closest-point query result, including the world-space
 * closest point, squared distance, barycentric coordinates, face normal, side, triangle
 * indices, and the object index within the TLAS.
 *
 * Barycoord convention matches {@link rayIntersectionResultStruct}: `(bary_a, bary_b, bary_c)`
 * where each component is the weight for the corresponding vertex in `faceIndices.xyz`.
 * @type {StructTypeNode}
 * @section TSL Structs
 */
export const pointQueryResultStruct = new StructTypeNode( {
	faceIndices: 'vec4u',
	closestPoint: 'vec3f',
	found: 'bool',
	barycoord: 'vec3f',
	objectIndex: 'uint',
	faceNormal: 'vec3f',
	side: 'float',
	distanceSq: 'float',
}, 'PointQueryResult' );
