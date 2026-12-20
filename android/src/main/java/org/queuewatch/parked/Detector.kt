package org.queuewatch.parked

import android.content.Context
import androidx.camera.core.ImageProxy
import java.nio.ByteBuffer
import java.nio.ByteOrder
import org.tensorflow.lite.Interpreter

internal class Detector(context:Context):AutoCloseable {
    private val model=context.assets.open("efficientdet.tflite").use {
        val bytes=it.readBytes()
        ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder()).apply { put(bytes); rewind() }
    }
    private val engine=Interpreter(model,Interpreter.Options().setNumThreads(2))
    private val rgb=ByteBuffer.allocateDirect(320*320*3).order(ByteOrder.nativeOrder())
    private val count=engine.getOutputTensor(0).shape()[1]
    private val boxes=Array(1){ Array(count){FloatArray(4)} }
    private val classes=Array(1){FloatArray(count)}
    private val scores=Array(1){FloatArray(count)}
    private val outputs=mutableMapOf<Int,Any>(0 to boxes,1 to classes,2 to scores,3 to FloatArray(1))
    private val labels=mapOf(2 to "Car",3 to "Motorcycle",5 to "Bus",7 to "Truck")
    private val tracker=Tracker()
    override fun close()=engine.close()

    fun analyze(image:ImageProxy,time:Long):Observation {
        val plane=image.planes[0]
        val data=plane.buffer
        val w=image.width
        val h=image.height
        val angle=image.imageInfo.rotationDegrees
        val rotated=angle==90 || angle==270
        val width=if(rotated) h else w
        val height=if(rotated) w else h
        val size=maxOf(width,height)
        val left=(size-width)/2
        val top=(size-height)/2
        fun offset(x:Int,y:Int):Int {
            val u=when(angle){90->y;180->w-1-x;270->w-1-y;else->x}
            val v=when(angle){90->h-1-x;180->h-1-y;270->x;else->y}
            return data.position()+v*plane.rowStride+u*plane.pixelStride
        }
        fun byte(i:Int)=data.get(i).toInt() and 255
        val luma=IntArray(3072){ i->
            val k=offset((i%64)*width/64,(i/64)*height/48)
            (77*byte(k)+150*byte(k+1)+29*byte(k+2)) shr 8
        }
        rgb.clear()
        for(j in 0..319) for(i in 0..319){
            val x=i*size/320-left
            val y=j*size/320-top
            if(x in 0 until width && y in 0 until height){
                val k=offset(x,y)
                rgb.put(data.get(k)).put(data.get(k+1)).put(data.get(k+2))
            } else rgb.put(0).put(0).put(0)
        }
        rgb.rewind()
        engine.runForMultipleInputsOutputs(arrayOf<Any>(rgb),outputs)
        fun x(v:Float)=((v*size-left)/width).coerceIn(0f,1f)
        fun y(v:Float)=((v*size-top)/height).coerceIn(0f,1f)
        val hits=(0 until (outputs[3] as FloatArray)[0].toInt().coerceIn(0,count)).mapNotNull { i ->
            val kind=labels[classes[0][i].toInt()] ?: return@mapNotNull null
            val a=boxes[0][i]
            BoxHit(kind,scores[0][i],x(a[1]),y(a[0]),x(a[3]),y(a[2]))
        }
        return tracker.update(time,hits,fogScore(luma))
    }
}
