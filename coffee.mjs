import {getStore} from '@netlify/blobs'
import {handle} from '../engine.mjs'
export default req=>handle(req,getStore({name:'atz-coffee',consistency:'strong'}),process.env)
