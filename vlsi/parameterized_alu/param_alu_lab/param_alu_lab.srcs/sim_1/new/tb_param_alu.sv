`timescale 1ns / 1ps

module alu_tb;
    parameter WIDTH = 4;

    reg  [WIDTH-1:0] a, b;
    reg  [2:0]       op;
    wire [WIDTH-1:0] y;
    wire             zero, carry, overflow, negative;

    integer passed = 0;

    alu #(.WIDTH(WIDTH)) dut (
        .a(a), .b(b), .op(op),
        .y(y), .zero(zero), .carry(carry),
        .overflow(overflow), .negative(negative)
    );

    task check;
        input [WIDTH-1:0] exp_y;
        input             exp_z, exp_c, exp_v, exp_n;
        input [8*20:1]    test_name;
        begin
            #5;
            if (y !== exp_y || zero !== exp_z || carry !== exp_c || overflow !== exp_v || negative !== exp_n) begin
                $display("FAIL [%0s]: A=%b B=%b OP=%b | Got Y=%b ZCVN=%b%b%b%b | Exp Y=%b ZCVN=%b%b%b%b",
                         test_name, a, b, op, y, zero, carry, overflow, negative,
                         exp_y, exp_z, exp_c, exp_v, exp_n);
                $finish;
            end else begin
                $display("PASS [%0s]: Y=%b ZCVN=%b%b%b%b", test_name, y, zero, carry, overflow, negative);
                passed = passed + 1;
            end
        end
    endtask

    initial begin
        // Test 1: Signed Overflow (+7 + 1 = -8 -> Y=1000, Z=0, C=0, V=1, N=1)
        a = 4'b0111; b = 4'b0001; op = 3'b000;
        check(4'b1000, 1'b0, 1'b0, 1'b1, 1'b1, "ADD_OVF");

        // Test 2: Unsigned Carry + Zero Flag (15 + 1 = 16 -> Y=0000, Z=1, C=1, V=0, N=0)
        a = 4'b1111; b = 4'b0001; op = 3'b000;
        check(4'b0000, 1'b1, 1'b1, 1'b0, 1'b0, "ADD_CARRY_ZERO");

        // Test 3: Subtraction Zero (5 - 5 = 0 -> Y=0000, Z=1, C=1, V=0, N=0)
        a = 4'b0101; b = 4'b0101; op = 3'b001;
        check(4'b0000, 1'b1, 1'b1, 1'b0, 1'b0, "SUB_ZERO");

        // Test 4: Logical Shift Left (3 << 2 = 12 -> Y=1100, Z=0, C=0, V=0, N=1)
        a = 4'b0011; b = 4'b0010; op = 3'b101;
        check(4'b1100, 1'b0, 1'b0, 1'b0, 1'b1, "SHIFT_LEFT");

        // Test 5: Signed Set Less Than (-2 < +1 -> True -> Y=0001, Z=0, C=0, V=0, N=0)
        a = 4'b1110; b = 4'b0001; op = 3'b111;
        check(4'b0001, 1'b0, 1'b0, 1'b0, 1'b0, "SLT_SIGNED");

        $display("ALL %0d TESTS PASSED SUCCESSFULLY!", passed);
        $finish;
    end
endmodule
