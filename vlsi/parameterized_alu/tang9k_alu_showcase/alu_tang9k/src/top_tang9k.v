module top_tang9k (
    input  wire       clk,      // 27 MHz (Pin 52)
    input  wire       btn_s1,   // Step / Manual Mode (Pin 4, Active-Low)
    input  wire       btn_s2,   // Hold for Flag View (Pin 3, Active-Low)
    output wire [5:0] led       // Onboard LEDs (Active-Low)
);

    // 1. 1-Second Heartbeat & Auto-Stepper (27,000,000 cycles)
    reg [24:0] cnt_1s = 25'd0;
    reg        heartbeat = 1'b0;
    wire       tick_1s = (cnt_1s == 25'd26_999_999);

    always @(posedge clk) begin
        if (tick_1s) begin
            cnt_1s    <= 25'd0;
            heartbeat <= ~heartbeat;
        end else begin
            cnt_1s <= cnt_1s + 25'd1;
        end
    end

    // 2. Debounce Button S1 (20 ms = 540,000 cycles at 27 MHz)
    reg [19:0] db_cnt = 20'd0;
    reg        s1_clean = 1'b1;
    reg        s1_prev  = 1'b1;
    reg        manual_mode = 1'b0;

    always @(posedge clk) begin
        if (btn_s1 != s1_clean) begin
            db_cnt <= db_cnt + 20'd1;
            if (db_cnt == 20'd540_000) begin
                s1_clean <= btn_s1;
                db_cnt   <= 20'd0;
            end
        end else begin
            db_cnt <= 20'd0;
        end
        s1_prev <= s1_clean;
    end

    wire s1_pressed = (s1_prev == 1'b1) && (s1_clean == 1'b0);

    // 3. Showcase Test Vector ROM (8 Interesting Edge Cases)
    reg [2:0] step_idx = 3'd0;
    reg [3:0] test_a, test_b;
    reg [2:0] test_op;

    always @(posedge clk) begin
        if (s1_pressed) begin
            manual_mode <= 1'b1;
            step_idx    <= step_idx + 3'd1;
        end else if (!manual_mode && tick_1s) begin
            step_idx    <= step_idx + 3'd1;
        end
    end

    always @(*) begin
        case (step_idx)
            3'd0: {test_a, test_b, test_op} = {4'd3,  4'd2,  3'b000}; // 3 + 2 = 5 (Normal)
            3'd1: {test_a, test_b, test_op} = {4'd7,  4'd1,  3'b000}; // 7 + 1 = -8 (Overflow V=1, N=1)
            3'd2: {test_a, test_b, test_op} = {4'd15, 4'd1,  3'b000}; // 15 + 1 = 0 (Carry C=1, Zero Z=1)
            3'd3: {test_a, test_b, test_op} = {4'd5,  4'd5,  3'b001}; // 5 - 5 = 0 (Zero Z=1, C=1)
            3'd4: {test_a, test_b, test_op} = {4'b1010, 4'b1100, 3'b010}; // AND -> 1000 (N=1)
            3'd5: {test_a, test_b, test_op} = {4'b0101, 4'b0011, 3'b100}; // XOR -> 0110
            3'd6: {test_a, test_b, test_op} = {4'b0001, 4'd3,  3'b101}; // 1 << 3 = 1000 (N=1)
            3'd7: {test_a, test_b, test_op} = {4'b1110, 4'd1,  3'b111}; // -2 < 1 -> 0001 (SLT)
        endcase
    end

    // 4. Instantiate 4-Bit ALU
    wire [3:0] alu_y;
    wire       z, c, v, n;

    alu #(.WIDTH(4)) u_alu (
        .a(test_a), .b(test_b), .op(test_op),
        .y(alu_y), .zero(z), .carry(c), .overflow(v), .negative(n)
    );

    // 5. LED Multiplexer (Invert for Tang Nano 9K Active-Low LEDs)
    wire flag_view = ~btn_s2; // Active when S2 is held down
    wire [3:0] lower_leds = flag_view ? {z, c, v, n} : alu_y;

    assign led = ~{heartbeat, flag_view, lower_leds};

endmodule
