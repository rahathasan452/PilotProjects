module alu #(
    parameter WIDTH = 4
)(
    input  wire [WIDTH-1:0] a,
    input  wire [WIDTH-1:0] b,
    input  wire [2:0]       op,
    output reg  [WIDTH-1:0] y,
    output wire             zero,
    output reg              carry,
    output reg              overflow,
    output wire             negative
);

    localparam SHAMT_W = $clog2(WIDTH);
    wire [WIDTH:0] add_ext = {1'b0, a} + {1'b0, b};
    wire [WIDTH:0] sub_ext = {1'b0, a} - {1'b0, b};

    always @(*) begin
        y        = {WIDTH{1'b0}};
        carry    = 1'b0;
        overflow = 1'b0;

        case (op)
            3'b000: begin // ADD
                y        = add_ext[WIDTH-1:0];
                carry    = add_ext[WIDTH];
                overflow = (a[WIDTH-1] == b[WIDTH-1]) && (y[WIDTH-1] != a[WIDTH-1]);
            end
            3'b001: begin // SUB
                y        = sub_ext[WIDTH-1:0];
                carry    = ~sub_ext[WIDTH]; // 1 = no borrow
                overflow = (a[WIDTH-1] != b[WIDTH-1]) && (y[WIDTH-1] != a[WIDTH-1]);
            end
            3'b010: y = a & b;                  // AND
            3'b011: y = a | b;                  // OR
            3'b100: y = a ^ b;                  // XOR
            3'b101: y = a << b[SHAMT_W-1:0];    // SLL
            3'b110: y = a >> b[SHAMT_W-1:0];    // SRL
            3'b111: y = ($signed(a) < $signed(b)) ? {{(WIDTH-1){1'b0}}, 1'b1} : {WIDTH{1'b0}}; // SLT
            default: y = {WIDTH{1'b0}};
        endcase
    end

    assign zero     = (y == {WIDTH{1'b0}});
    assign negative = y[WIDTH-1];

endmodule
