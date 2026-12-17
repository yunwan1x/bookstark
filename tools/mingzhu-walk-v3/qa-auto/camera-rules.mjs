import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {strict as assert} from 'node:assert';
import {installInfill,wallLimit} from '../src/world/infill.js';

const square=(x,z,w,d)=>[[x,z],[x+w,z],[x+w,z+d],[x,z+d],[x,z]];
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-6,actual+' vs '+expected);
const shop=square(1.07,0,.035,3);
near(wallLimit(shop,0,1,8,0,.42),(1.07-.42)/8); // both ends outside a thin wall
near(wallLimit(shop,0,1,8,0,.42,0,.06),.06);
near(wallLimit(shop,2,1,-3,0,.42),(2-1.105-.42)/3);
near(wallLimit(shop,0,-1,3,0,.42),1);
near(wallLimit(shop,1.02,1,0,2,.42),0);
near(wallLimit(shop,0,-.25,2,0,.42),.325);
const notch=[[0,0],[3,0],[3,1],[1,1],[1,3],[0,3],[0,0]];
near(wallLimit(notch,1.8,1.8,3,1,.42),1);
near(wallLimit(notch,1.8,1.8,0,-3,.42),.38/3);
const fill=installInfill(THREE,null,{extensions:[],houses:[],water:[]},()=>4);
fill.addOuter(square(65,-4,6,3),5);
const cast=(y,Y=y)=>fill.cameraLimit(60,y,-2,72,Y,-2,.42,1);
near(cast(5.3),(5-.42)/12); // across the 64 m cell boundary
near(cast(11),1); // roof below
near(cast(-2),1); // street below
near(cast(11,8), (11-9.42)/3); // enter from the roof
near(cast(5,21),1); // clear before crossing the wall
near(fill.cameraLimit(72,5,-3,60,5,-3,.42,1),.58/12);
near(fill.cameraLimit(72,5,-3,60,5,-3,.42,.01),.01);
console.log('camera geometry OK');
