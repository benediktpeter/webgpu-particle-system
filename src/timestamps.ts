export class TimeStamps {

    private readonly _capacity = 4;
    public static readonly START_COMPUTE_IDX = 0;
    public static readonly END_COMPUTE_IDX = 1;
    public static readonly START_RENDER_IDX = 2;
    public static readonly END_RENDER_IDX = 3;

    private _querySet : GPUQuerySet;
    private _queryBuffer: GPUBuffer;
    private _device: GPUDevice;


    constructor(device: GPUDevice) {
        this._device = device
        this._querySet = device.createQuerySet({
            type: "timestamp",
            count: this._capacity,
        });
        this._queryBuffer = device.createBuffer({
            size: 8 * this._capacity,
            usage: GPUBufferUsage.QUERY_RESOLVE
                | GPUBufferUsage.STORAGE
                | GPUBufferUsage.COPY_SRC
                | GPUBufferUsage.COPY_DST,
        });
    }

    public validatePassTimestampWrites(): void {
        const timestampWrites: any = this.getPassTimestampWrites(0, 1);
        const commandEncoder = this._device.createCommandEncoder();
        commandEncoder.beginComputePass({timestampWrites}).end();

        const texture = this._device.createTexture({
            size: {width: 1, height: 1},
            format: "rgba8unorm",
            usage: GPUTextureUsage.RENDER_ATTACHMENT,
        });
        try {
            commandEncoder.beginRenderPass({
                colorAttachments: [{
                    view: texture.createView(),
                    loadOp: "clear",
                    storeOp: "discard",
                }],
                timestampWrites,
            }).end();
        } finally {
            texture.destroy();
        }
    }

    public async getWholeBuffer() : Promise<ArrayBuffer>{
        const size = this._queryBuffer.size;
        const gpuReadBuffer = this._device.createBuffer({size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
        const copyEncoder = this._device.createCommandEncoder();
        copyEncoder.copyBufferToBuffer(this._queryBuffer, 0, gpuReadBuffer, 0, size);
        const copyCommands = copyEncoder.finish();
        this._device.queue.submit([copyCommands]);
        await gpuReadBuffer.mapAsync(GPUMapMode.READ);
        return gpuReadBuffer.getMappedRange();
    }

    public async getBufferEntry(index: number) : Promise<number>{
        const buffer = await this.getWholeBuffer()
        const array = new BigInt64Array(buffer);
        return Number(array[index]);
    }

    public async getAllBufferEntries(): Promise<number[]> {
        let result: number[] = new Array(5);
        const buffer = await this.getWholeBuffer()
        const bufferArray = new BigInt64Array(buffer);
        for(let i = 0; i < 5; i++) {
            result[i] = Number(bufferArray[i])
        }
        return result;
    }

    public getPassTimestampWrites(beginningOfPassWriteIndex: number, endOfPassWriteIndex: number) {
        return {
            querySet: this.querySet,
            beginningOfPassWriteIndex,
            endOfPassWriteIndex
        };
    }

    public resolveQuerySet(commandEncoder : GPUCommandEncoder){
        commandEncoder.resolveQuerySet(this.querySet,0, this.capacity, this.queryBuffer, 0);
    }
    get capacity(): number {
        return this._capacity;
    }

    get querySet(): any {
        return this._querySet;
    }

    get queryBuffer(): any {
        return this._queryBuffer;
    }
}
